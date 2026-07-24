import { useWalletStore } from '../stores/walletStore';
import injectMyWallet from './injected-helper';
// import "~services/dappProvider" // 导入即执行（自动注入）
import * as constant from './type_constant';
import { ethers, Wallet, formatEther } from 'ethers';

import CryptoJS from 'crypto-js';

console.log('background 脚本启动了');

// 初始化钱包状态
const initWallet = () => {
  const walletStore = useWalletStore.getState()
  // TODO 初始化逻辑
  console.log('🔄 初始化钱包状态完成'); 
}

const responseCallbacks = new Map<string, (res: any) => void>();

// 模拟交易状态更新函数
function notifyPopupStatusUpdate(hash: string, status: 'pending' | 'confirmed' | 'failed', msg: string) {
  // 向所有扩展页面广播消息
  chrome.runtime.sendMessage({
    type: 'TX_STATUS_UPDATE',
    data: { hash, status, message: msg }
  }).catch((err) => {
    // 如果 Popup 未打开，sendMessage 会抛出错误 "Could not establish connection"，这是正常的
    console.log('Popup is not open or not listening:', err);
  });
}



//  Background 注册消息监听器
const setupMessageListener = () => {
  console.log('🔄 监听来自 message-bridge 的消息');
  // Chrome 插件 Background Service Worker 中的消息监听器，用于监听来自其他部分（如 Popup、Content Script）的消息，并处理钱包连接请求。
  // chrome.runtime.onMessage.addListener 注册消息监听器  
  // message	接收到的消息对象
  // sender	发送者信息（标签页、扩展等）
  // sendResponse	回调函数，用于返回响应
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log("background 收到消息:", message.type, "来自标签页：", sender.tab?.id, sender);

    if(message.type === constant.PROVIDER_REQUEST) {
      const walletStore = useWalletStore.getState()
      if(message.method === 'eth_requestAccounts') {

        const func = ()=>{
            try {
                // 从 sender 里直接拿到发起请求的 DApp 完整来源
              // const origin = new URL(sender.origin).origin
                const origin =  sender.origin
                console.log('sender=',sender, origin)

              const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
              responseCallbacks.set(requestId, sendResponse);
              // 把弹窗创建逻辑放到微任务队列，不要阻塞当前同步执行栈
              queueMicrotask(async () => {
                await chrome.windows.create({
                  url: chrome.runtime.getURL(`tabs/authorize.html?origin=${encodeURIComponent(origin)}&reqId=${requestId}`),
                  type: 'popup',
                  width: 400,
                  height: 600
                });
                console.log("授权窗口创建成功，窗口ID：");
              })
        
            } catch (err) {
              console.error("创建授权窗口失败：", err);
              sendResponse({ error: "创建授权窗口失败", detail: String(err) });
            }
        }

        // 还没有钱包账号
        if (!walletStore || !walletStore.currentAccount) { 
          const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        
          responseCallbacks.set(requestId, func);

          try {
            // 动态设置带参数的 popup 地址
            chrome.action.setPopup({
              popup: chrome.runtime.getURL(`popup.html?reqId=${requestId}`)
            })

            queueMicrotask(async () => {
              await chrome.action.openPopup()
              console.log("唤起Popup创建钱包");
            })

            // 唤起Popup创建钱包
            // await chrome.action.openPopup()
            // popup 关闭后重置默认 popup，避免后续打开残留旧参数
            setTimeout(() => {
              chrome.action.setPopup({ popup: "popup.html" })
            }, 500)

            // 这里不调用 sendResponse，Promise 持续挂起等待
          } catch (e) { 
            // 弹窗打开失败，清理并返回错误
            responseCallbacks.delete(requestId);
            setTimeout(() => {
              chrome.action.setPopup({ popup: "popup.html" })
            }, 500)
            sendResponse({ data: { error: '打开钱包失败，请手动点击插件图标' }});
          }

          return true 
        }

        if (!walletStore.allowedOrigins.includes(sender.origin)) {
          // 1. 未授权：缓存请求，打开授权弹窗
          func()
        } else {
          // 2. 已授权，直接返回地址
          sendResponse({
            data: {
              currentAccount:{address: walletStore.currentAccount.address}, 
              isLocked:walletStore.isLocked, 
              currentNetwork: walletStore.currentNetwork
            }
          })
        }

        // 明确告诉Chrome我要异步延迟返回响应，不要自动兜底
        return true;
      }

      if(message.method === 'eth_sendTransaction') {
         const func = async(password)=>{
          console.log('eth_sendTransaction_password', password)
            // 标记为异步回调，Chrome会保持消息端口开放等待sendResponse被调用
          // ;(async () => {
            try {
              const provider = walletStore.getProvider()
              const currentAccount = walletStore.currentAccount;

              // 解密本地加密存储的私钥
              const decryptedPrivateKey = CryptoJS.AES.decrypt(
                    currentAccount.privateKey,
                    password
                  ).toString(CryptoJS.enc.Utf8);
              const wallet = new Wallet(decryptedPrivateKey, provider);
              const txParams = message.params;
              console.log('back-txParams', txParams)

              // 3. 自动获取pending状态的nonce，完全等价原web3.eth.getTransactionCount的'pending'逻辑
              // 避免因上一笔未确认交易导致nonce重复，引发交易排队失败
              const correctNonce = await provider.getTransactionCount(
                txParams.from as `0x${string}`,
                'pending'
              )

            // 构造完整交易对象
            // ethers 会自动处理 hex 字符串到 BigNumber 的转换
            const transaction: ethers.TransactionRequest = {
              ...txParams,
              // to: txParams.to,
              // value: txParams.value ? ethers.BigNumber.from(txParams.value) : ethers.BigNumber.from(0),
              // data: txParams.data, // 直接透传 data，包含 approve 或 swap 的函数选择器及参数
              // gasLimit: txParams.gas ? ethers.BigNumber.from(txParams.gas) : undefined,
              nonce: txParams.nonce || correctNonce,
              //  可选：自动预估Gas上限，避免手动传入Gas不足导致回滚
              gasLimit: txParams.gasLimit ?? (await provider.estimateGas(txParams) * 120n) / 100n,
              // 可选：自动适配EIP-1559新交易格式，自动获取当前链的合理Gas费
              maxPriorityFeePerGas: txParams.maxPriorityFeePerGas ?? (await provider.getFeeData()).maxPriorityFeePerGas,
              maxFeePerGas: txParams.maxFeePerGas ?? (await provider.getFeeData()).maxFeePerGas
            };
            console.log('back-transaction', transaction)
              // 发送交易
              // 如果 data 是 approve，这笔交易就是授权
              // 如果 data 是 swap，这笔交易就是兑换

              // 签名并广播交易，await等待交易提交到节点
              // {error: 'insufficient funds for intrinsic transaction cost …28" } }, code=INSUFFICIENT_FUNDS, version=6.15.0)'}
              const tx = await wallet.sendTransaction(transaction);
              console.log('back-broadcastTx', tx)

              const txHash = tx.hash;
              // 2. 通知 Popup：交易已提交 (Pending)
              notifyPopupStatusUpdate(txHash, 'pending', '交易已提交，等待打包...');

              // 3. 等待交易上链并确认
              const receipt = await tx.wait(); 
              if (receipt.status === 1) {
                notifyPopupStatusUpdate(txHash, 'confirmed', '交易成功！');
              } else {
                notifyPopupStatusUpdate(txHash, 'failed', '交易执行失败');
              }

              // 返回交易哈希给DApp页面
              sendResponse({data:txHash})
            } catch (err) {
               notifyPopupStatusUpdate('', 'failed', '交易跟踪出错或超时');

              // 所有异常统一返回错误信息，DApp侧可以正常捕获交易失败场景
              sendResponse({ data: { error: (err as Error).message }});
            }
          // })()
         }

         
        try {
            // 从 sender 里直接拿到发起请求的 DApp 完整来源
          const origin = sender.origin

          const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          responseCallbacks.set(requestId, func);
          // 把弹窗创建逻辑放到微任务队列，不要阻塞当前同步执行栈
          const formatTo = `${message.params.to.slice(0, 7)}...${message.params.to.slice(-5)}`
          queueMicrotask(async () => {
            const txParams = message.params;
            const provider = walletStore.getProvider()
            const estimatedGas = (await provider.estimateGas(txParams) * 120n) / 100n
            // 获取当前推荐的 Gas 价格
            const feeData = await provider.getFeeData();
            // 算出预估总网络费
            const totalFeeWei = estimatedGas * feeData.maxFeePerGas;
            const totalFeeEth = formatEther(totalFeeWei); 
            await chrome.windows.create({
              url: chrome.runtime.getURL(`tabs/authTransaction.html?formatTo=${formatTo}&origin=${encodeURIComponent(origin)}&reqId=${requestId}&totalFeeEth=${totalFeeEth}`),
              type: 'popup',
              width: 400,
              height: 600
            });
            console.log("授权交易窗口创建成功");
          })
    
        } catch (err) {
          console.error("创建授权交易窗口失败：", err);
          sendResponse({ error: "创建授权交易窗口失败", detail: String(err) });
        }

      //  必须return true，否则Chrome会直接关闭消息通道，异步逻辑执行后sendResponse会失效
      return true
      }
    }

    // 处理来自content/main.ts->dappProvider.ts  获取需要用到的store数据
    if (message.type === constant.WALLET_STORE) {
      const {currentAccount, isLocked, currentNetwork, allowedOrigins} = useWalletStore.getState()
      sendResponse({
        data: {
          currentAccount:{address: currentAccount.address}, 
          isLocked, 
          currentNetwork,
          allowedOrigins
        }
      })
      return true
    }

    // 处理连接请求
    if (message.type === constant.WALLET_CONNECT) {
      const walletStore = useWalletStore.getState() // 获取 Zustand Store 当前状态
      

      // 还没有钱包账号
      if (!walletStore || !walletStore.currentAccount) { 
        const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        responseCallbacks.set(requestId, sendResponse);

        try {
          // 动态设置带参数的 popup 地址
          chrome.action.setPopup({
            popup: chrome.runtime.getURL(`popup.html?reqId=${requestId}`)
          })

          queueMicrotask(async () => {
            await chrome.action.openPopup()
            console.log("唤起Popup创建钱包");
          })

          // 唤起Popup创建钱包
          // await chrome.action.openPopup()
          // popup 关闭后重置默认 popup，避免后续打开残留旧参数
          setTimeout(() => {
            chrome.action.setPopup({ popup: "popup.html" })
          }, 500)

          // 这里不调用 sendResponse，Promise 持续挂起等待
        } catch (e) { 
          // 弹窗打开失败，清理并返回错误
          responseCallbacks.delete(requestId);
          setTimeout(() => {
            chrome.action.setPopup({ popup: "popup.html" })
          }, 500)
          sendResponse({ data: { error: '打开钱包失败，请手动点击插件图标' }});
        }

        // 先给前端临时提示，不会直接结束连接
        // sendResponse({
        //   status: "pending",
        //   message: "请在插件内创建/导入钱包，完成后自动连接"
        //   // data: {
        //   //   error: "未检测到钱包账户，已自动打开插件钱包页面，请先导入/创建账户"
        //   // }
        // })
        return true 
      } else {
        // 已有账号，直接正常走连接逻辑
        try {
          // 执行钱包连接操作（异步）
          walletStore.connect().then(() => {
            const account = walletStore.currentAccount
            // 成功时返回账户信息
            sendResponse({
              data: { account }
            })
          }).catch((error) => {
            sendResponse({
              data: { error: error.message },
            })
          })
        } catch (error) {
          sendResponse({
            data: { error: error instanceof Error ? error.message : '连接失败' },
          })
        }
      }
      return true
    }

    // 钱包连接就绪
    if (message.type === constant.WALLET_READY) {
      const account = message.data.account
      console.log('background-ready',message)
     
      // if(!walletStore || !walletStore.currentAccount) {
      //   return
      // }

      // 2. 遍历所有挂起的请求，返回地址
      // for (const [reqId, callback] of responseCallbacks) {
      //   if (callback) {
      //     console.log('background-ready',responseCallbacks, callback)
      //     // 【最关键一步】返回地址，Content Script 的 Promise resolve，RainbowKit 收到地址自动连接
      //     callback({
      //       status: 'success',
      //       data: { account },
      //     });
      //     responseCallbacks.delete(reqId);
      //   }
      // }

      const targetReqId = message.reqId
        const targetCallback = responseCallbacks.get(targetReqId)
        console.log('background-ready-targetCallback',targetCallback, account)
        if(targetCallback) {
            // 仅触发当前对应请求的回调，返回符合EIP-1193规范的账户数组
            // targetCallback([account])
            if(message.method === 'create_wallet') {
               if(!message.data.account) {
                  return
                }
              targetCallback({
                status: 'success',
                data: { account },
              });
            } else if(message.method === 'auth_connect') {
              const origin = message.data.origin
              const walletStore = useWalletStore.getState()
              // 添加授权记录
              if (!walletStore.allowedOrigins.includes(origin)) {
                walletStore.addAllowedOrigin(origin)
              }

              targetCallback({
                data: {
                  currentAccount:{address: walletStore.currentAccount.address}, 
                  isLocked:walletStore.isLocked, 
                  currentNetwork: walletStore.currentNetwork
                }
              })
            } else if(message.method === 'auth_transaction') {
              targetCallback(message.data.password); 
            }
            
            responseCallbacks.delete(targetReqId)
        }

      sendResponse({ success: true });
      return true;
    }

    // 获取账号请求
    if (message.type === constant.WALLET_GET_ACCOUNT) {
      const walletStore = useWalletStore.getState()
      const account = walletStore.currentAccount
      sendResponse({
        data: { account }
      })
      return true
    }
    
    // 处理签名
    if (message.type === constant.WALLET_SIGN_MESSAGE) {
      if (!message.data || !message.data.message) {
        sendResponse({
          data: { error: '缺少签名信息' },
        })
        return true 
      }
      const walletStore = useWalletStore.getState()
      try {
        walletStore.signMessage(message.data.message) // 对消息进行签名
        .then((signedMessage) => {
          sendResponse({
            data: { signedMessage }
          })
        })
        .catch((error) => {
          sendResponse({
            data: { error: error.message },
          })
        })
      } catch (error) {
        sendResponse({
          data: { error: error instanceof Error ? error.message : '签名失败' },
        })
      }
      return true
    }

    // 处理断开连接
    if (message.type === constant.WALLET_DISCONNECT) {
      const walletStore = useWalletStore.getState()
      const origin = sender.origin
       // 删除授权记录
      if (walletStore.allowedOrigins.includes(origin)) {
        walletStore.removeAllowedOrigin(origin)
      }
      walletStore.disconnect()
      sendResponse({
        data: { success: true }
      })
      return true
    }

    // 未知类型消息
    sendResponse({
      data: { error: '未知消息类型' },
    })
    return true
  })
}


// 注入钱包脚本到页面  覆盖所有场景：页面加载 + 页面切换
const setupScriptInjection = () => {
  // 当页面加载完成时注入
  // Chrome 插件的 Background Service Worker 中监听页面加载事件的逻辑，用于在页面加载完成后自动注入 myWallet 对象到网页的 JavaScript 环境中。
  /*chrome.tabs.onUpdated.addListener	监听标签页更新事件 
    tabId	      发生更新的标签页 ID
    changeInfo	更新信息（状态、URL 等）
    tab	        标签页对象*/
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // changeInfo.status === 'complete'	页面加载完成
    // tab.url && !tab.url.startsWith('chrome://')	确保是普通网页，而非 Chrome 内部页面
    if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome://')) {
      console.log("🔄 页面加载完成，开始注入 myWallet:", tab.url)
      //chrome.scripting.executeScript 注入脚本到页面
      chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN", //在网页主世界执行（而非隔离世界）
        func: injectMyWallet // 要执行的函数（在页面中注入 myWallet）
      }, () => {
        // 检查是否有错误
        if (chrome.runtime.lastError) {
          console.error("❌ Background script: 注入失败", chrome.runtime.lastError)
        } else {
          console.log("✅ Background script: myWallet 注入完成")
        }
      })
    }
  })

  // 当标签页激活时也注入（备用机制）
  // Background Service Worker 中监听标签页激活事件的逻辑，用于在用户切换到某个标签页时自动注入 myWallet 对象。
  /* chrome.tabs.onActivated.addListener	监听标签页激活（切换）事件 
    e.tabId	被激活的标签页 ID
    chrome.tabs.get(e.tabId, callback)	获取标签页详细信息
    tab.url && !tab.url.startsWith('chrome://')	确保是普通网页

    chrome.scripting.executeScript	注入脚本到页面
      world: "MAIN"	在网页主世界执行
      func: injectMyWallet	注入 myWallet 对象的函数
    chrome.runtime.lastError	检查注入是否成功

  */
  chrome.tabs.onActivated.addListener((e) => {
    chrome.tabs.get(e.tabId, (tab) => {
      if (tab.url && !tab.url.startsWith('chrome://')) {
        console.log("🔄 标签页激活，注入 myWallet:", tab.url)
        chrome.scripting.executeScript({
          target: { tabId: e.tabId },
          world: "MAIN",
          func: injectMyWallet
        }, () => {
          if (chrome.runtime.lastError) {
            console.error("❌ Background script: 注入失败", chrome.runtime.lastError)
          } else {
            console.log("✅ Background script: myWallet 注入完成")
          }
        })  
      }
    })  
  })
}

// 初始化
initWallet()
setupMessageListener()
setupScriptInjection()

// 监听扩展安装事件
chrome.runtime.onInstalled.addListener((details) => {
  console.log('🔄 扩展安装事件:', details.reason);
  if (details.reason === 'install') {
    // 执行安装时的操作
    console.log('🔄 扩展安装完成');
  }
})
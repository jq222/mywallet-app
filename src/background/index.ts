import { useWalletStore } from '../stores/walletStore';
import injectMyWallet from './injected-helper';
// import "~services/dappProvider" // 导入即执行（自动注入）
import * as constant from './type_constant';

console.log('background 脚本启动了');

// 初始化钱包状态
const initWallet = () => {
  const walletStore = useWalletStore.getState()
  // TODO 初始化逻辑
  console.log('🔄 初始化钱包状态完成'); 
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
    console.log("background 收到消息:", message.type, "来自标签页：", sender.tab?.id);

    // 处理来自content/main.ts->dappProvider.ts
    if (message.type === constant.PROVIDER_REQUEST) {
      const walletStore = useWalletStore.getState()
      sendResponse({
        data: walletStore
      })
      return true
    }

    // 处理连接请求
    if (message.type === constant.WALLET_CONNECT) {
      const walletStore = useWalletStore.getState() // 获取 Zustand Store 当前状态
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
      return true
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
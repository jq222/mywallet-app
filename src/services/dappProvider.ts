// DApp Provider Service - 实现EIP-1102和EIP-747标准
import { ethers, type TransactionRequest } from 'ethers';
import { useWalletStore } from '@/stores/walletStore';

interface DappRequest {
  id: string;
  method: string;
  params: any[];
  origin: string;
}

interface WalletProvider {
  isMyWallet: boolean;
  request: (request: { method: string; params?: any[] }) => Promise<any>;
  on: (event: string, handler: Function) => void;
  removeListener: (event: string, handler: Function) => void;
  selectedAddress: string | null;
  chainId: string | null;
  networkVersion: string | null;
}

  const WALLET_CONNECT = 'WALLET_CONNECT'
  const WALLET_GET_ACCOUNT = 'WALLET_GET_ACCOUNT'
  const WALLET_SIGN_MESSAGE = 'WALLET_SIGN_MESSAGE'
  const WALLET_DISCONNECT = 'WALLET_DISCONNECT'
  const WALLET_STORE = 'WALLET_STORE'
  const PROVIDER_REQUEST = 'PROVIDER_REQUEST'
  const PROVIDER_RESPONSE = 'PROVIDER_RESPONSE'
  
// implements 告诉 TypeScript：这个类必须实现 WalletProvider 中定义的所有属性和方法
// 确保代码符合 EIP-1193 标准，可以替代 MetaMask 的 Provider
class MyWalletProvider implements WalletProvider {
  // 公共属性
  public isMyWallet = true; // 标识这是自定义钱包
  public selectedAddress: string | null = null; // 当前选中的钱包地址
  public chainId: string | null = null; // 当前链 ID
  public networkVersion: string | null = null; // 网络版本
 
  
  // 私有属性
  private eventListeners: Map<string, Function[]> = new Map(); // 存储所有监听器的 Map: 事件监听器映射	存储所有注册的回调函数，按事件名称分组
  private connectedAccounts: string[] = []; // 已连接的账户列表	存储所有已授权连接的地址

  // 在实例化时自动调用 updateWalletState()，初始化钱包状态。
  constructor() {
    this.updateWalletState();
  }

  // 更新钱包状态的逻辑: 从存储获取最新的钱包状态，更新 selectedAddress、chainId 等属性。
  private async updateWalletState() {
    await this.sendRequest(WALLET_CONNECT, [], WALLET_CONNECT);
    const store = await this.sendRequest('getstore', [], WALLET_STORE);
    console.log('store=',store)
    // const store = useWalletStore.getState(); // 在组件外部获取 Store 的当前状态  直接获取当前状态（不触发 React 更新）
    // await store.connect()
    
    if (store.currentAccount && !store.isLocked) {
      this.selectedAddress = store.currentAccount.address;
      this.connectedAccounts = [store.currentAccount.address];
      this.chainId = `0x${store.currentNetwork.chainId.toString(16)}`;
      this.networkVersion = store.currentNetwork.chainId.toString();
    } else {
      this.selectedAddress = null;
      this.connectedAccounts = [];
      this.chainId = null;
      this.networkVersion = null;
    }
  }

  // 请求id
  generateRequestId():string {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  } 
  
// 发送请求到 content script
  private sendRequest(method: string, params: any, type?:string): Promise<any> {
     const requestId = this.generateRequestId() // 请求 ID 生成器
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
          window.removeEventListener('message', handleResponse)
          reject(`请求超时 (30s): ${method}`)
        }, 30000)

     // 发送到content/main桥 (ISOLATED)
        window.postMessage({
          type: type || "PROVIDER_REQUEST",
          requestId,
          method,
          params,
          from: 'dappProvider'
        }, "*")

          // 监听来自content/main.ts连接结果
        const handleResponse = (event: MessageEvent) => {
          //  console.log("dapphandleResponse1:", event.data);
          if(!(event.source === window &&
            event.data &&
            (event.data.type === PROVIDER_REQUEST || event.data.type === PROVIDER_RESPONSE  || event.data.type === WALLET_CONNECT || event.data.type === WALLET_STORE) &&
            event.data.from === 'content-main' &&
            event.data.requestId === requestId)) {
              return
            }
          console.log("dapphandleResponse:", event.data);
          
          //  清除监听
          window.removeEventListener('message', handleResponse)
          clearTimeout(timer);

          if (event.data.success) {
            resolve(event.data.data)
          } else {
            reject(event.data.error || '连接失败')
          }
        }

        // 2. 监听message-bridge响应   
        window.addEventListener('message', handleResponse)  
    })
  }


  /*import walletProvider from "~providers/walletProvider"
  // 在 Background 中处理消息 调用连接方法
   */
  async request(request: { method: string; params?: any[] }): Promise<any> {
    const { method, params = [] } = request;
    console.log('method=',method, params)
   
    let storeData;

    switch (method) {
      case 'eth_requestAccounts':
        // 弹出授权窗口，返回用户地址
        const data = await this.sendRequest(method, params,PROVIDER_REQUEST);
        console.log('eth_requestAccounts-store',data)
        return this.handleRequestAccounts(data);
      
      case 'eth_accounts':
        storeData = await this.sendRequest('getstore', [], WALLET_STORE);
        if (!storeData.allowedOrigins.includes(window.location.origin)) {return []}
        return this.connectedAccounts;  // 返回当前已授权的账户

      case 'wallet_revokePermissions':
        await this.sendRequest(method, params, WALLET_DISCONNECT)
        return ""

      // case 'eth_call':
      //   // 读取方法
      //   storeData = await this.sendRequest('getstore', [], WALLET_STORE);
      //   return this.handleCall(params, storeData); // 已连接的账户列表	存储所有已授权连接的地址
      
      case 'eth_chainId':
        this.updateWalletState(); // 从存储获取最新的钱包状态，更新 selectedAddress、chainId 等属性。
        return this.chainId;
      
      case 'net_version':
        this.updateWalletState();
        return this.networkVersion;
      
      case 'wallet_watchAsset':
        return this.handleWatchAsset(params[0]); // 向钱包添加代币
      
      case 'wallet_addEthereumChain':
        return this.handleAddEthereumChain(params[0]); //添加自定义网络
      
      case 'wallet_switchEthereumChain':
        return this.handleSwitchEthereumChain(params[0]); // 切换当前网络
      
      case 'eth_sendTransaction':
        storeData = await this.sendRequest('getstore', [], WALLET_STORE);
        return this.handleSendTransaction(params[0],storeData); //发送交易
      
      case 'eth_sign':
      case 'personal_sign':
        return this.handleSign(method, params); // 打开签名确认界面
      
      
      case 'eth_signTypedData':
      case 'eth_signTypedData_v3':
      case 'eth_signTypedData_v4':
        return this.handleSignTypedData(method, params);  // 打开签名确认界面

      default:
        // 对于其他方法，转发到实际的provider
        const store = useWalletStore.getState();
        const provider = store.getProvider();
        if (provider) {
          return provider.send(method, params);
        }
        throw new Error(`Unsupported method: ${method}`);
    }
  }


  // EIP-1102: eth_requestAccounts
  // 模拟了 MetaMask 的 eth_requestAccounts RPC 方法，用于连接钱包并返回账户列表。它的实现包含了事件通知和Promise 异步处理。
  //私有异步方法, 返回 Promise，最终返回字符串数组（账户列表）
  private async handleRequestAccounts(store): Promise<string[]> {
    return new Promise((resolve, reject) => { // 手动创建 Promise
  
    // 因为 dappProvider.ts 运行在 Content Script 环境，而 Zustand Store 的 persist 中间件在 Content Script 中没有被初始化，没有从 chrome.storage.local 恢复数据。
      // const store = useWalletStore.getState();
      if (store.isLocked) {
        reject(new Error('Wallet is locked'));
        return;
      }

      if (!store.currentAccount) {
        reject(new Error('No account available'));
        return;
      }

      // // 在实际实现中，这里应该显示一个确认对话框让用户批准
      // // 目前简化处理，直接返回当前账户
      const account = store.currentAccount.address;
      this.connectedAccounts = [account];
      this.selectedAddress = account;
      
      this.emit('accountsChanged', [account]); // 触发accountsChanged 事件通知监听器
      resolve([account]); // 成功返回账户列表
    });
  }


// RainbowKit 连接自定义 MyWallet 插件后，DApp 调用provider.request({method:"eth_call", params:[callData, blockTag]})
  // private async handleCall(params:any[], store): Promise<string[]> {
  //   console.log('paramscall=',params)
  //   // return new Promise((resolve, reject) => {
  //     const [callObject, blockNumber] = params;
  //     if (!callObject || !callObject.to) {
  //       throw new Error('Invalid call: missing "to" address');
  //     }
  
  //     const { to, data, from } = callObject;

  //     this.chainId = `0x${store.currentNetwork.chainId.toString(16)}`;
  //     const chainId = parseInt(this.chainId, 16);
  //     const rpcUrl = store?.currentNetwork?.rpcUrl
  //     if (!rpcUrl) {
  //         throw new Error(`Unsupported chain ID: ${chainId}`);
  //     }
  //       // 构造 RPC 请求
  //       const rpcRequest = JSON.stringify({
  //         jsonrpc: '2.0',
  //         id: Date.now(),
  //         method: 'eth_call',
  //         params: [
  //           {
  //             to,
  //             data,
  //             from: callObject.from || undefined,
  //           },
  //           blockNumber || 'latest'
  //         ]
  //       });
  //       console.log('eth_call RPC 请求:', rpcRequest);

  //       try {
  //           // 发送 RPC 请求到节点
  //           const response = await fetch(rpcUrl, {
  //             method: 'POST',
  //             headers: {
  //               'Content-Type': 'application/json',
  //             },
  //             body: rpcRequest
  //           });

  //         if (!response.ok) {
  //           throw new Error(`HTTP error! status: ${response.status}`);
  //         }
  //         const result = await response.json();
        
  //         if (result.error) {
  //           throw new Error(result.error.message);
  //         }
  //         console.log('eth_call 结果:', result.result);
  //         return result.result;
  //       } catch (error) {
  //         console.error('eth_call 失败:', error);
  //         throw error;
  //       }
  //   // })
  // }

  // EIP-747: wallet_watchAsset
  // 是 EIP-747（wallet_watchAsset） 标准的实现，用于向钱包添加代币/NFT 监控。
  private async handleWatchAsset(params: any): Promise<boolean> {
    return new Promise((resolve, reject) => {
      try {
        // 解构参数：type（代币类型）、options（代币详情）
        const { type, options } = params;
        const store = useWalletStore.getState();
        
        if (!['ERC20', 'ERC721', 'ERC1155'].includes(type)) {
          reject(new Error('Unsupported asset type'));
          return;
        }

        // 在实际实现中，这里应该显示一个确认对话框
        // 目前简化处理，直接添加代币
        const token = {
          address: options.address,
          symbol: options.symbol,
          name: options.symbol, // 简化处理
          decimals: options.decimals || 18,
          type: type as 'ERC20' | 'ERC721' | 'ERC1155',
          image: options.image
        };

        store.addToken(token);
        resolve(true);
      } catch (error) {
        reject(error);
      }
    });
  }

  // 是 EIP-3085（wallet_addEthereumChain） 标准的实现，用于向钱包添加自定义网络（RPC 配置）
  private async handleAddEthereumChain(params: any): Promise<null> {
    return new Promise((resolve, reject) => {
      try {
        const store = useWalletStore.getState();
        const network = {
          id: params.chainName.toLowerCase().replace(/\s+/g, '-'),
          name: params.chainName,  // 网络名称
          rpcUrl: params.rpcUrls[0],  // RPC 节点
          chainId: parseInt(params.chainId, 16),  // 链 ID（十六进制字符串）
          symbol: params.nativeCurrency.symbol,
          blockExplorerUrl: params.blockExplorerUrls?.[0] // 区块浏览器（可选）
        };

        store.addNetwork(network); // 将网络添加到钱包存储
        resolve(null);
      } catch (error) {
        reject(error);
      }
    });
  }

  private async handleSwitchEthereumChain(params: any): Promise<null> {
    return new Promise((resolve, reject) => {
      try {
        const store = useWalletStore.getState();
        const chainId = parseInt(params.chainId, 16);
        const network = store.networks.find(net => net.chainId === chainId);
        
        if (!network) {
          reject(new Error('Network not found'));
          return;
        }

        // 切换当前网络
        store.switchNetwork(network.id);
        this.emit('chainChanged', params.chainId);
        resolve(null);
      } catch (error) {
        reject(error);
      }
    });
  }

  private async handleSendTransaction(txParams: any, store): Promise<string> {
    return new Promise(async(resolve, reject) => {
      const origin = window.location.origin;
       // 校验域名授权
      if (!store.allowedOrigins || !store.allowedOrigins.includes(origin)) {
        throw new Error("未授权该DApp，请先调用eth_requestAccounts连接钱包")
      }

    // 1. 验证必要字段
      if (!txParams.to) {
        throw new Error('Invalid transaction: missing "to" field');
      }

    // 在实际实现中，这里应该打开发送交易的界面
    if (!txParams.from) throw new Error("交易缺少必填的from发起地址")
    // if (!ethers.isAddress(params.from)) throw new Error("交易发起地址格式非法")

    this.chainId = `0x${store.currentNetwork.chainId.toString(16)}`;

    // 2. 标准化交易对象
    // 注意：Token 交易 value 通常为 '0x0'，data 包含 ABI 编码
    // 如果normalizedTx.data === '0x'：这是普通ETH转账交易，没有调用任何合约方法，不存在方法名。
    // 如果normalizedTx.to字段为空/未设置：这是合约部署交易，data字段存储的是合约字节码，不是方法调用编码，也没有对应的方法名。
    const normalizedTx = {
      from: txParams.from,
      to: txParams.to,
      value: txParams.value || '0x0',
      data: txParams.data || '0x', 
      gas: txParams.gas,
      gasPrice: txParams.gasPrice, // 或者使用 maxFeePerGas/maxPriorityFeePerGas for EIP-1559
      maxFeePerGas: txParams.maxFeePerGas,
      maxPriorityFeePerGas: txParams.maxPriorityFeePerGas,
      nonce: txParams.nonce,
      chainId: parseInt(this.chainId, 16),
    };

    try {
      const result = await this.sendRequest('eth_sendTransaction', normalizedTx, PROVIDER_REQUEST);
      console.log('eth_sendTransation_result',result)
      if (result.error) throw new Error(result.error);
      resolve(result);
    } catch (error) {
      reject(error);
    }
    // const chainId = parseInt(this.chainId, 16);

      // -------------------------- 2. 自动补全缺失的交易参数 --------------------------
    // const filledTx: TransactionRequest = {
    //   ...params,
    //   // 自动填充当前链的chainId，避免重放攻击
    //   chainId: params.chainId ?? this.chainId,
    //   // 自动获取最新nonce，避免nonce冲突导致交易排队失败
    //   nonce: params.nonce ?? await this.rpcProvider.getTransactionCount(rawTxParams.from),
    //   }
    // }
    })
    // 目前返回模拟的交易哈希
    // throw new Error('Please use the wallet interface to send transactions');
  }

  private async handleSign(method: string, params: any[]): Promise<string> {
    // 在实际实现中，这里应该打开签名确认界面
    throw new Error('Signing not implemented');
  }

  private async handleSignTypedData(method: string, params: any[]): Promise<string> {
    // 在实际实现中，这里应该打开签名确认界面
    throw new Error('Typed data signing not implemented');
  }

  // 事件监听器注册方法，实现了发布-订阅模式中的"订阅"功能。它允许外部代码注册事件处理函数，当特定事件发生时这些函数会被调用。
  on(event: string, handler: Function): void {
    // 检查是否已有该事件的监听器列表
    if (!this.eventListeners.has(event)) {
      // 如果不存在，创建空数组
      this.eventListeners.set(event, []);
    }
    // 将处理函数添加到该事件的监听器列表中
    this.eventListeners.get(event)!.push(handler);
  }

   // 移除一个监听器的执行函数
  removeListener(event: string, handler: Function): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(handler);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

   // 触发事件
  //  用于执行所有已注册的事件监听器。它从 eventListeners Map 中获取指定事件的所有回调函数，并依次执行它们。
  private emit(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event); // 获取该事件的监听器列表
    if (listeners) {
      // 依次执行所有监听器
      listeners.forEach(listener => {
        // 捕获单个监听器的错误，防止影响其他监听器
        try {
          listener(data);
        } catch (error) {
          console.error('Error in event listener:', error);
        }
      });
    }
  }
}

// 创建provider实例
export const myWalletProvider = new MyWalletProvider();

// 注入到window对象 (模拟content script)
export const injectProvider = () => {
  if (typeof window !== 'undefined') {
    (window as any).ethereum = myWalletProvider;
    
    // 注入到window.mywallet
    (window as any).mywallet = myWalletProvider;

    // 触发ethereum注入事件
    // 通知页面 Provider 已准备就绪: 在浏览器全局对象上派发一个自定义事件，用于通知整个页面
    // 创建一个名为 'ethereum#initialized' 的事件    事件名称（# 是命名约定，表示这是一个内部/系统事件）
    window.dispatchEvent(new Event('ethereum#initialized')); // 派发初始化事件
  }
};

//模块加载时立即执行 在应用启动时自动注入  // 模拟初始化过程 
//模块加载时立即执行: 当 Content Script 导入这个文件时，这段代码就会运行
// injectProvider() 会在模块加载时把 window.ethereum 注入到页面
if (typeof window !== 'undefined') {
  console.log('dappPro1')
  injectProvider();
}

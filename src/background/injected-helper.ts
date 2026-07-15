
//  网页主世界
export default function injectMyWallet() {
  console.log("injected-helper");
  
  // 检查是否已注入, myWallet 已存在，跳过注入
  if (window.myWallet || window.myWalletInjected) {
    return
  }

  const WALLET_CONNECT = 'WALLET_CONNECT'
  const WALLET_GET_ACCOUNT = 'WALLET_GET_ACCOUNT'
  const WALLET_SIGN_MESSAGE = 'WALLET_SIGN_MESSAGE'
  const WALLET_DISCONNECT = 'WALLET_DISCONNECT'
  // 请求id
  const generateRequestId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  
  const myWallet = {
    // 连接钱包
    connect: async () => {
      console.log('connect');
      
      return new Promise((resolve, reject) => {
        console.log('发送信息到 message-bridge');
        
        const requestId = generateRequestId() // 请求 ID 生成器
        console.log('requestId :', requestId);
        console.log("aaaaaa");
        
        console.log(WALLET_CONNECT);
        
        
        
        // 向message-bridge桥接发送连接请求
        const message = {
          type: WALLET_CONNECT,
          requestId,
          from : 'injected-helper' // 消息来源标识，由注入的脚本在发送消息时设置 // 只有你的注入脚本会使用这个标识, 防止其他脚本伪造消息
        }
        // window.postMessage(message, '*')
        console.log(message);
        console.log(window.location.origin);
        
        // window.postMessage(message, "*") 是浏览器中 跨文档通信（Cross-document messaging） 的核心 API，用于向当前窗口中的所有上下文（包括页面主世界、iframe、Content Script 等）广播消息。
        /*window.postMessage	向当前窗口的所有上下文发送消息
          message	要发送的数据（可以是任意 JSON 可序列化的值）
          "*"	目标源（* 表示不限制，任何来源都可以接收） 
          作用：在当前窗口的所有帧（包括主页面、iframe、Web Worker）中广播一条消息。*/
        window.postMessage(message, "*") // 1. 发送消息到 Content Script

        // 监听连接结果
        const handleResponse = (event: MessageEvent) => {
          console.log("handleResponse:", event);
          
          // if (
          //   event.source !== window || 
          //   !event.data || 
          //   event.data.from !== 'injected-helper' || 
          //   event.data.requestId !== requestId) {
          //   return
          // }
          if (!_isValidResponse(event, requestId)) return
          //  清除监听
          window.removeEventListener('message', handleResponse)

          if (event.data.success) {
            resolve(event.data.data.account)
          } else {
            reject(event.data.error || '连接失败')
          }
        }

        // message-bridge桥接转发消息到background，在回调函数里发送window.postMessage({ from: 'message-bridge'， data: response.data})
        // 2. 监听message-bridge响应   
        window.addEventListener('message', handleResponse)

        // 超时处理
        setTimeout(() => {
          window.removeEventListener('message', handleResponse)
          reject('连接超时')
        }, 30000)
      })
    },
    // 获取当前账户信息
    getAccount: async () => {
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        const message = {
          type: WALLET_GET_ACCOUNT,
          requestId,
          from : 'injected-helper'
        }
        window.postMessage(message, "*")  // 向message-bridge桥接发送连接请求

        const handleResponse = (event: MessageEvent) => {
          // if (
          //   event.source !== window || 
          //   !event.data || 
          //   event.data.from !== 'injected-helper' || 
          //   event.data.requestId !== requestId) {
          //   return
          // }
          if (!_isValidResponse(event, requestId)) return
          window.removeEventListener('message', handleResponse)

          if (event.data.success) {
            resolve(event.data.data.account)
          } else {
            reject(event.data.error || '获取账户信息失败')
          }
        }
         // message-bridge桥接转发消息到background，在回调函数里发送window.postMessage({ from: 'message-bridge'， data: response.data})
         // 2. 监听message-bridge响应  
        window.addEventListener('message', handleResponse)
      })
    },
    // 签名信息
    signMessage: async (message: string) => {
      console.log('signMessage:', message);
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        const messageData = {
          type: WALLET_SIGN_MESSAGE,
          data: { message },
          requestId,
          from : 'injected-helper'
        }
        console.log(messageData);
        window.postMessage(messageData, window.location.origin)
        console.log('22');
        const handleResponse = (event: MessageEvent) => {
          console.log(event);
          
          if (!_isValidResponse(event, requestId)) return
          window.removeEventListener('message', handleResponse)

          if (event.data.success) {
            resolve(event.data.data.signedMessage)
          } else {
            reject(event.data.error || '签名失败')
          }
        }
        window.addEventListener('message', handleResponse)
        setTimeout(() => {
          window.removeEventListener('message', handleResponse)
          reject('签名超时')
        }, 30000)
      })
    },
    // 断开连接
    disconnect: async () => {
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        const message = {
          type: WALLET_DISCONNECT,
          requestId,
          from : 'injected-helper'
        }
        window.postMessage(message, "*")

        const handleResponse = (event: MessageEvent) => {
          // 验证发送消息来源于Content Script 'message-bridge'
          if (!_isValidResponse(event, requestId)) return
          window.removeEventListener('message', handleResponse) //移除监听
          resolve(true)
        }
        window.addEventListener('message', handleResponse)
      })
    }
  }
  function _isValidResponse(event: MessageEvent, requestId: string) {
    return event.source === window &&
            event.data &&
            event.data.from === 'message-bridge' &&
            event.data.requestId === requestId
  }
  
  window.myWallet = myWallet  // 注入 myWallet 对象
  window.myWalletInjected = true
  console.log("myWallet 已经注入到页面"); 
}  
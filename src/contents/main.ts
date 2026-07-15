import type { PlasmoCSConfig } from "plasmo"

// 1. Content Script 配置
export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],      // 在所有页面运行
  // world: "ISOLATED"
}
//   world: "ISOLATED"  // ✅ 使用 ISOLATED，可以访问 chrome.storage
// world: "MAIN"                 // 在网页主世界执行（关键！）  MAIN 世界 = 网页主世界，运行在浏览器环境，不是扩展环境，所以 chrome.storage API 可能无法访问。


// 直接监听 chrome.storage 的变化
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes['wallet-store']) {
    console.log('chrome.storage 数据变化:',changes)
    console.log('旧值:', changes['wallet-store'].oldValue)
    console.log('新值:', changes['wallet-store'].newValue)
    
    const newValue = changes['wallet-store'].newValue
    if (newValue) {
      // 同步到 localStorage
      localStorage.setItem('wallet-store', JSON.stringify(newValue))
      console.log('已同步到 localStorage')
    }
  }
})

  // 统一发送响应
function sendResponse(requestId: string, success: boolean, data?: any, error?: string) {
  window.postMessage({
    type: "PROVIDER_RESPONSE",
    requestId,
    from: 'content-main',
    success,
    data,
    error
  }, "*");
}


// 监听来自 DAppProvider 的请求
window.addEventListener('message', async (event) => {
  // 验证消息
  if (!(event.source === window &&
      event.data &&
      event.data.type === "PROVIDER_REQUEST" &&
      event.data.from === 'dappProvider')) {
    return;
  }

  const { requestId, method, params = [] } = event.data;
  console.log(`Content Script main 收到dappProvider请求 ${requestId}:`, { method, params });

  // 转发消息到background/index.ts
  chrome.runtime.sendMessage(
    {
      type: event.data.type,
      requestId: event.data.requestId,
      data: event.data.data
    },
    (response) => {
       // 处理 Background 的响应
      console.log("收到来自 background 的响应：", response)
      if (chrome.runtime.lastError) {
        // 3. 收到 Background 的响应
        console.error("转发消息到background失败：", chrome.runtime.lastError)
         // 4. 转发响应给网页主世界 injected-helper
         window.postMessage({
          type: "PROVIDER_RESPONSE",
          from: 'content-main',
          requestId: event.data.requestId,
          success: false,
          error: chrome.runtime.lastError.message
         }, window.location.origin)
         return
      }
      
      window.postMessage({
        type: "PROVIDER_RESPONSE",
        from: 'content-main',
        requestId: event.data.requestId,
        success: true,
        data: response.data
      }, "*")
    }
  )

  // try {
  //   const result = await chrome.storage.local.get('wallet-store')
  //   const data = result['wallet-store']
  //   console.log('数据data',data.state)
  //   // 发送成功响应
  //   sendResponse(requestId, true, data.state);
  //   console.log(`请求 ${requestId} 处理成功:`, data.state);
  // } catch (error) {
  //   console.error('读取失败:', error)
  // }

  

  // try {
  //   // 处理不同的方法
  //   let result: any;

  //   switch (method) {
  //     case 'eth_requestAccounts':
  //       result = await handleRequestAccounts();
  //       break;
      
  //     case 'eth_accounts':
  //       result = await handleAccounts();
  //       break;
      
  //     case 'eth_chainId':
  //       result = await handleChainId();
  //       break;
      
  //     case 'eth_getBalance':
  //       result = await handleGetBalance(params[0]);
  //       break;
      
  //     case 'eth_sign':
  //       result = await handleSignMessage(params[0]);
  //       break;
      
  //     case 'eth_sendTransaction':
  //       result = await handleSendTransaction(params[0]);
  //       break;
      
  //     default:
  //       throw new Error(`不支持的方法: ${method}`);
  //   }

    // 发送成功响应
    // sendResponse(requestId, true, result);
    // console.log(`✅ 请求 ${requestId} 处理成功:`, result);

  // } catch (error) {
  //   // 发送错误响应
  //   const errorMessage = error instanceof Error ? error.message : '未知错误';
  //   sendResponse(requestId, false, null, errorMessage);
  //   console.error(`❌ 请求 ${requestId} 处理失败:`, errorMessage);
  // }
})



// storage.watch({
//     "wallet-store": (change)=>{
//       console.log("数据变化", change)
//       // 手动同步到 localStorage
//       if (change.newValue) {
//         localStorage.setItem('wallet-store', JSON.stringify(change.newValue))
//         console.log('✅ 已同步到 localStorage')
//       }
//     }
//   })

// async function init() {
//   try {
//     const result = await chrome.storage.local.get('wallet-store')
//     const data = result['wallet-store']
//     console.log('数据data',data.state)
//   } catch (error) {
//     console.error('❌ 读取失败:', error)
//   }
// }

// init()

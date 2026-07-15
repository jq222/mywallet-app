/**
 * 桥接脚本
 * 
 * 网页(injected-helper)消息 => 桥接(message-bridge)转发 => 插件(background/index)接受到网页消息，处理消息并返回处理信息 => 桥接将处理的信息转给 => 网页
 * 
 * 网页脚本：插入到网页上下文， 但是不能访问不到 chrom.runtime
 */
// import type { PlasmoCSConfig } from "plasmo";

// export const config: PlasmoCSConfig = {
//   matches: ["<all_urls>"]
// }
// console.log("message-bridge.ts 已经加载");

//  Content Script：监听网页消息，转发到 Background 
// 监听来自 网页主世界injected-helper 的消息
window.addEventListener("message", (event) => {
  
  /*用于确保只处理来自可信来源（injected-helper）的有效消息。
    // event.source !== window 消息来源不是当前窗口 → 拒绝  ✅ 只接受来自同一窗口的消息
      // 拒绝来自以下来源的消息： 防止恶意 iframe 伪造消息, 确保消息来自当前页面上下文
        // - iframe 中发送的消息
        // - 其他标签页发送的消息
        // - 浏览器插件发送的消息
    // !event.data	          没有消息数据 → 拒绝
    //  event.data.from !== "injected-helper"	来源标识不是 "injected-helper" → 拒绝  ✅ 只接受来自 injected-helper 的消息
    // !event.data.type	      缺少消息类型 → 拒绝
    // !event.data.requestId	缺少请求 ID → 拒绝 
          请求 ID 用于：
            // - 匹配请求和响应
            // - 防止重复处理
            // - 跟踪异步调用*/
  if (
    event.source !== window ||
    !event.data ||
    event.data.from !== "injected-helper" ||
    !event.data.type ||
    !event.data.requestId
  ) {
    return
  }
console.log("收到来自 injected-helper 的消息：", event);
  // 是 Content Script 将来自网页的消息转发给 Background Service Worker 的核心逻辑，并使用回调函数处理 Background 的响应。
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
          from: 'message-bridge',
          requestId: event.data.requestId,
          success: false,
          error: chrome.runtime.lastError.message
         }, window.location.origin)
         return
      }
      
      window.postMessage({
        from: 'message-bridge',
        requestId: event.data.requestId,
        success: true,
        data: response.data
      }, "*")
    }
  )
})

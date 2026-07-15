import type { PlasmoCSConfig } from "plasmo"
import "~services/dappProvider" // 导入即执行（自动注入）

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],      // 在所有页面运行
  world: "MAIN"  // MAIN 世界 = 网页主世界，运行在浏览器环境，不是扩展环境，所以 chrome.storage API 可能无法访问。
}
import * as React from "react"

const MOBILE_BREAKPOINT = 768

// 用于检测当前设备是否为移动端，并根据窗口宽度变化自动更新状态。
export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined) // 状态初始为 undefined（避免 SSR 水合不匹配）

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`) // 创建媒体查询对象
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener("change", onChange) // 监听窗口大小变化
    // 设置 isMobile = true 的条件：window.innerWidth < 768 （手机/小屏平板）
    // 对应 Tailwind 的 sm 断点（640px）和 md 断点（768px）
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT) // 初始化状态
    return () => mql.removeEventListener("change", onChange) // 清理事件监听
  }, [])

  return !!isMobile
}

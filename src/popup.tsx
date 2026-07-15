import { TooltipProvider } from "@radix-ui/react-tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "./components/ui/sonner";
import { Toaster } from "./components/ui/toaster";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import "./style.css";

const queryClient = new QueryClient({}) //缓存

/*┌─────────────────────────────────────────────────────┐
│              QueryClientProvider                    │  ← React Query 状态管理
│  ┌─────────────────────────────────────────────────┐│
│  │           TooltipProvider                      ││  ← Radix UI 提示框
│  │  ┌─────────────────────────────────────────────┐││
│  │  │          BrowserRouter                     │││  ← React Router 路由
│  │  │  ┌──────────────────────────────────────┐  │││
│  │  │  │         Routes                       │  │││
│  │  │  │  Route: /popup.html → Index          │  │││
│  │  │  │  Route: * → NotFound                 │  │││
│  │  │  └──────────────────────────────────────┘  │││
│  │  └─────────────────────────────────────────────┘││
│  └─────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────┘ 
@radix-ui/react-tooltip	  无样式 UI 组件库	提供提示框功能，TooltipProvider 是上下文提供者
    提供提示框上下文：使 @radix-ui/react-tooltip 的 Tooltip 和 TooltipTrigger 等组件正常工作。
    全局配置：可以设置延迟时间、动画速度等。
@tanstack/react-query	    数据请求状态管理	管理异步数据（缓存、重试、加载状态），QueryClientProvider 提供全局配置
  全局数据管理：为整个应用提供 React Query 的上下文。
  queryClient：需要在组件外部创建，

  在插件中的应用场景
  场景	            示例
  获取 NFT 数据	   useQuery({ queryKey: ['nfts'], queryFn: fetchNFTs })
  缓存链上数据	   避免频繁请求 RPC 节点
  登录状态管理	   缓存用户签名后的 token

react-router-dom	        React 路由库	   管理页面路由，BrowserRouter、Route、Routes 用于定义不同路径下的组件
  /popup.html	<Index />	当 Popup 打开时，显示主界面
  *（通配符）	<NotFound />	匹配所有未定义的路径，显示 404 页面
*/
export default function popup() {
  // 获取当前路径
  const currentPath = window.location.pathname
  console.log("currentPath", currentPath)
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/popup.html" element={<div className="w-[400px]"><Index /></div> } />
            <Route path="*" element={<div className="w-[400px]"><NotFound /></div>} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  )
}

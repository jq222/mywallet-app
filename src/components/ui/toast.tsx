import * as React from "react"
import * as ToastPrimitives from "@radix-ui/react-toast"
import { cva, type VariantProps } from "class-variance-authority"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const ToastProvider = ToastPrimitives.Provider

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>, // 转发的 ref 类型
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport> // 组件 Props 类型
>(({ className, ...props }, ref) => (
  // 组件实现
  <ToastPrimitives.Viewport
    ref={ref}
    className={cn(
      "fixed top-0 z-[100] flex max-h-screen w-full flex-col-reverse p-4 sm:bottom-0 sm:right-0 sm:top-auto sm:flex-col md:max-w-[420px]",
      className
    )}
    {...props}
  />
))
ToastViewport.displayName = ToastPrimitives.Viewport.displayName

// 使用 class-variance-authority (CVA) 库来定义一个具有变体（variants）功能的 Toast 组件样式。
/*
toast({
  title: "请输入密码",
  variant: "destructive"  // ← 红色警告
}) */
const toastVariants = cva(
  "group pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-md border p-6 pr-8 shadow-lg transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-bottom-full",
  {
    variants: {
      variant: {
        default: "border bg-background text-foreground", // 默认样式，使用背景色和前景色
        destructive: "destructive group border-destructive bg-destructive text-destructive-foreground", // 错误提示
      },
    },
    defaultVariants: {
      variant: "default", // 当未指定 variant 时，默认使用 "default"。
    },
  }
)

// 定义了一个类型安全的 Toast 组件，它基于 Radix UI 构建，支持自定义变体（variant），可以转发 ref 让父组件访问 DOM，并且所有原生属性都能通过 props 透传到底层
// React.forwardRef 让父组件可以获取底层 DOM 元素引用
// ComponentPropsWithoutRef<typeof Root> 获取 Root 组件的 Props 类型
// VariantProps<typeof toastVariants>  提取自定义变体类型
/*type ToastVariants = {
  variant?: "default" | "destructive" | null | undefined;
} */
// ToastPrimitives.Root : Radix UI 的底层 Toast 根组件
const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>, //  获取正确的 Ref 类型
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> &
    VariantProps<typeof toastVariants> // ← 提取 variant 类型
>(({ className, variant, ...props }, ref) => {
  return (
    <ToastPrimitives.Root
      ref={ref}
      className={cn(toastVariants({ variant }), className)}  // ← 应用样式
      {...props}
    />
  )
})
Toast.displayName = ToastPrimitives.Root.displayName

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    className={cn(
      "inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-transparent px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 group-[.destructive]:border-muted/40 group-[.destructive]:hover:border-destructive/30 group-[.destructive]:hover:bg-destructive group-[.destructive]:hover:text-destructive-foreground group-[.destructive]:focus:ring-destructive",
      className
    )}
    {...props}
  />
))
ToastAction.displayName = ToastPrimitives.Action.displayName

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    className={cn(
      "absolute right-2 top-2 rounded-md p-1 text-foreground/50 opacity-0 transition-opacity hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 group-hover:opacity-100 group-[.destructive]:text-red-300 group-[.destructive]:hover:text-red-50 group-[.destructive]:focus:ring-red-400 group-[.destructive]:focus:ring-offset-red-600",
      className
    )}
    toast-close=""
    {...props}
  >
    <X className="h-4 w-4" />
  </ToastPrimitives.Close>
))
ToastClose.displayName = ToastPrimitives.Close.displayName

/*
ToastTitle 组件的作用是：
  1.‌提供默认样式‌：为 Toast 标题赋予一致的视觉风格（小号加粗字体）。
  2.‌保持灵活性‌：允许用户通过 className 覆盖或扩展样式。
  3.‌保留功能‌：完全继承 Radix UI 底层组件的无障碍特性和行为。
  4.‌优化开发体验‌：通过正确的类型定义和 display name，提供更好的 TypeScript 支持和调试体验。 */
const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>, // 指定了 ref 当前指向的元素类型（即底层 Title 组件的实例类型）。
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title> // 指定了组件接受的 props 类型，排除了 ref 属性本身，避免类型冲突。
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title
    ref={ref}
    className={cn("text-sm font-semibold", className)}
    {...props}
  />
))
ToastTitle.displayName = ToastPrimitives.Title.displayName

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    className={cn("text-sm opacity-90", className)}
    {...props}
  />
))
ToastDescription.displayName = ToastPrimitives.Description.displayName

// 定义一个新的类型别名 ToastProps，它包含了 Toast 组件所接受的所有属性（props），但‌不包含‌ ref 属性。
// ComponentPropsWithoutRef   功能‌：它接收一个组件类型作为参数，并返回该组件所有 props 的类型联合。  "WithoutRef" 的含义‌：它明确排除了 ref 属性。
// typeof Toast	获取 Toast 组件的类型（不是实例）
// 结合‌：ComponentPropsWithoutRef<typeof Toast> 告诉 TypeScript：“请查看 Toast 这个组件的定义，把它所有的 props 类型拿出来，去掉 ref，然后组成一个新类型。”
/*Toast 接受的 Props：
    ToastPrimitives.Root 的所有 props（open、onOpenChange、duration 等）
    自定义的 variant（"default" | "destructive"）
    className（额外 CSS 类名）
    其他透传的 HTML 属性 
ToastProps 得到的类型:
    type ToastProps = {
      // 来自 ToastPrimitives.Root
      open?: boolean
      onOpenChange?: (open: boolean) => void
      defaultOpen?: boolean
      duration?: number
      
      // 来自 VariantProps<typeof toastVariants>
      variant?: "default" | "destructive"
      
      // 来自 className
      className?: string
      
      // 其他 HTML 属性
      id?: string
      style?: React.CSSProperties
      onClick?: (event: React.MouseEvent<HTMLDivElement>) => void
      // ... 所有 div 元素支持的属性
    }*/
type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>

// typeof 运算符获取的是该组件本身的‌构造函数类型‌或‌函数类型‌（即组件的定义），而不是组件渲染后的结果。
// 如果 ToastAction 是一个函数组件，typeof ToastAction 就是那个函数的类型。
// React.ReactElement 代表一个虚拟 DOM 节点对象（即 JSX 表达式 <Component /> 在编译后生成的 JavaScript 对象）。
// React.ReactElement<typeof ToastAction> 描述了一个‌由 ToastAction 组件生成的虚拟 DOM 对象‌。
// 精确类型化‌：将一个普通的 React 元素限定为必须由 ToastAction 组件生成。
type ToastActionElement = React.ReactElement<typeof ToastAction>

export {
  type ToastProps, // 获取了 Toast 组件接受的所有 props 类型（不包括 ref）。
  type ToastActionElement,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
}

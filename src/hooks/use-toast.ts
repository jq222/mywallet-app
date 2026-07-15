import * as React from "react"

import type {
  ToastActionElement,
  ToastProps,
} from "@/components/ui/toast"

// 完整的 Toast 通知系统的实现代码，它是 shadcn/ui 中 Toast 组件背后的核心逻辑。
// 它使用 React 的 Context + Reducer 模式管理全局 Toast 通知的状态。

const TOAST_LIMIT = 1 // 最多同时显示 1 个 Toast（新 toast 会顶掉旧的）
const TOAST_REMOVE_DELAY = 1000000 // Toast 关闭后，延迟多久从 DOM 中移除（几乎永久保留，但不推荐） 1,000,000ms ≈ 16.7 分钟

// 这是 TypeScript 的交叉类型（Intersection Type）语法，使用 & 符号将多个类型合并成一个新类型。
//type Combined = TypeA & TypeB 含义：Combined 类型同时拥有 TypeA 和 TypeB 的所有属性。
type ToasterToast = ToastProps & {
  id: string // 唯一标识符，用于更新/关闭特定 Toast
  title?: React.ReactNode // Toast 标题
  description?: React.ReactNode // Toast 详细描述
  action?: ToastActionElement // 操作按钮（如"撤销"、"查看"）
}

// Action 类型定义
const actionTypes = {
  ADD_TOAST: "ADD_TOAST", // 添加新的 Toast   包含完整 Toast 对象
  UPDATE_TOAST: "UPDATE_TOAST", // 更新现有 Toast（标题、描述等） 通过 toast.id 匹配
  DISMISS_TOAST: "DISMISS_TOAST", // 关闭 Toast（触发动画关闭）  id可选，不传则关闭所有。
  REMOVE_TOAST: "REMOVE_TOAST", // 从 DOM 中移除 Toast          id可选，不传则移除所有
} as const

let count = 0

// 生成唯一 ID 的工具函数，通过循环递增计数器来产生不重复的字符串 ID
function genId() {
  /*Number.MAX_SAFE_INTEGER  // 9007199254740991 (约 9 千万亿) 
 
  如果没有取模: count = count + 1  调用 9007199254740992 次后：
    count = 9007199254740992  // 超出安全整数范围
 后续运算可能不精确，导致 ID 重复或错误
 
 使用取模后: count = (count + 1) % Number.MAX_SAFE_INTEGER
    当 count 达到 9007199254740990 时：
    (9007199254740990 + 1) % 9007199254740991 = 0
    从 0 重新开始循环
  优点：
    永远不会超过 Number.MAX_SAFE_INTEGER
    保证所有 ID 都是安全整数
    可以无限生成（循环使用）
// */
  count = (count + 1) % Number.MAX_SAFE_INTEGER // 计数器加 1，然后取模运算，确保不溢出
  return count.toString() // 将数字转为字符串返回
}

//提取类型 typeof variable	类型上下文（type context）	提取变量的类型
/*
actionTypes	JavaScript 常量对象（值）
typeof actionTypes	TypeScript 类型查询，提取对象的类型
type ActionType	定义一个新的类型别名

等价于：
 type ActionType = {
   readonly ADD_TOAST: "ADD_TOAST"
   readonly UPDATE_TOAST: "UPDATE_TOAST"
   readonly DISMISS_TOAST: "DISMISS_TOAST"
   readonly REMOVE_TOAST: "REMOVE_TOAST"
 } */
type ActionType = typeof actionTypes

type Action =
  | {
      type: ActionType["ADD_TOAST"]
      toast: ToasterToast
    }
  | {
      type: ActionType["UPDATE_TOAST"]
      toast: Partial<ToasterToast>
    }
  | {
      type: ActionType["DISMISS_TOAST"]
      toastId?: ToasterToast["id"]
    }
  | {
      type: ActionType["REMOVE_TOAST"]
      toastId?: ToasterToast["id"]
    }

interface State {
  toasts: ToasterToast[]
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>()

//  延迟删除队列 支持关闭动画	Toast 不会突然消失，平滑淡出
const addToRemoveQueue = (toastId: string) => {
  /*为什么需要这个队列？
      允许 Toast 有关闭动画（淡出、滑动等）
      动画结束后再从 DOM 移除，避免突然消失
 */
  if (toastTimeouts.has(toastId)) {
    return // 防止重复安排
  }

  // 延迟 1,000,000ms	16.7 分钟后	真正从 DOM 移除
  const timeout = setTimeout(() => {
    toastTimeouts.delete(toastId)
    dispatch({
      type: "REMOVE_TOAST",
      toastId: toastId,
    })
  }, TOAST_REMOVE_DELAY)

  toastTimeouts.set(toastId, timeout)
}

// ADD_TOAST: 新 Toast 插入到数组最前面; .slice(0, TOAST_LIMIT) 限制最多保留 1 个 Toast（自动丢弃旧的）
    // 返回的是一个全新的 State 对象： { toasts: [新Toast] }
    /* 
    1、初始状态: state = { toasts: [] }
    2、用户调用: toast({ title: "交易确认中", description: "请等待区块链确认..." })
    3、dispatch 触发: 
        dispatch({
          type: "ADD_TOAST",
          toast: {
            id: "1",
            title: "交易确认中",
            description: "请等待区块链确认...",
            open: true,
            // ...
          }
        })
    4、Reducer 处理: 
        case "ADD_TOAST":
            return {
              ...state,  // { toasts: [] }
              toasts: [
                { id: "1", title: "交易确认中", ... },  // 新 Toast
                ...[]  // 空数组
              ].slice(0, 1)  // → [{ id: "1", title: "交易确认中", ... }]
            }
     5、返回结果:
      {
        toasts: [
          { id: "1", title: "交易确认中", description: "请等待区块链确认...", open: true }
        ]
      } */

// UPDATE_TOAST: 根据 ID 匹配，更新特定 Toast 的属性
// DISMISS_TOAST: 调用 addToRemoveQueue 安排删除任务（延迟执行）; 立即将 Toast 的 open 设置为 false（触发关闭动画）
// REMOVE_TOAST: 最终从数组中移除 Toast（DOM 中消失）
export const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case "ADD_TOAST":
      return {
        ...state,   // ① 保留 state 的其他字段
        toasts: [action.toast, ...state.toasts].slice(0, TOAST_LIMIT), //新 Toast 插入到数组最前面; 限制最多保留 1 个 Toast
      }

    case "UPDATE_TOAST":
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === action.toast.id ? { ...t, ...action.toast } : t // 通过 toast.id 匹配
        ),
      }

    case "DISMISS_TOAST": {
      const { toastId } = action
      // id可选，不传则关闭所有

      // ! Side effects ! - This could be extracted into a dismissToast() action,
      // but I'll keep it here for simplicity
      if (toastId) {
        addToRemoveQueue(toastId)
      } else {
        state.toasts.forEach((toast) => {
          addToRemoveQueue(toast.id)
        })
      }

      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === toastId || toastId === undefined
            ? {
                ...t,
                open: false,
              }
            : t
        )
      }
    }
    case "REMOVE_TOAST":
      // id可选，不传则移除所有
      if (action.toastId === undefined) {
        return {
          ...state,
          toasts: [],
        }
      }
      return {
        ...state,
        toasts: state.toasts.filter((t) => t.id !== action.toastId),
      }
  }
}

// 状态管理
// 发布-订阅模式：listeners 存储所有订阅者（各组件实例）
// 每次 dispatch 更新状态后，通知所有订阅者重新渲染
/* listeners	变量名，存储所有订阅者函数
  Array<...>	TypeScript 数组类型语法，表示这是一个数组
  (state: State) => void	数组元素的类型：一个函数，接收 State 参数，无返回值  /  存储的是各个组件中的 setState 函数：
  = []	初始化为空数组*/
const listeners: Array<(state: State) => void> = []

let memoryState: State = { toasts: [] }

function dispatch(action: Action) {
  /*memoryState = {
      toasts: [
        {
          id: "1",
          title: "交易确认中",
          description: "请等待区块链确认...",
          open: true,
          onOpenChange: (open) => { if (!open) dismiss() },
          variant: "default"
        }
      ]
    } */
  memoryState = reducer(memoryState, action) // 更新状态: reducer 返回新 State
  listeners.forEach((listener) => { // 通知所有订阅者（各组件）更新 
    listener(memoryState)  // 每个订阅者收到新状态: 所有使用 useToast() 的组件重新渲染   Toast 显示在屏幕上
    // 组件 A 中的 setState 被调用: setState(newState)   → 组件 A 重新渲染，显示最新 Toast
  })
}

// TypeScript 的工具类型（Utility Type） Omit，它的作用是从 ToasterToast 类型中移除 id 字段，生成一个新的类型。
// 创建一个新类型 Toast，它拥有 ToasterToast 的所有属性，但不包括 id。
type Toast = Omit<ToasterToast, "id">

//  Toast 创建函数
/*
toast({ 
  title: "成功", 
  description: "数据已保存" 
})
  参数类型是 Toast（即 Omit<ToasterToast, "id">，不包含 id 字段）
   */
function toast({ ...props }: Toast) {
  const id = genId() // 生成唯一 ID: 调用 genId() 生成一个递增的数字字符串（如 "1"、"2"、"3"） 这个 ID 用于后续更新或关闭特定的 Toast

  // 用于更新当前 Toast 的内容的函数 ； 接收完整的 Toast 配置（包含 id）；dispatch触发更新 Action
  const update = (props: ToasterToast) =>
    dispatch({
      type: "UPDATE_TOAST",
      toast: { ...props, id }, //合并传入的 props 和当前 id
    })

  // 用于关闭当前 Toast的函数 / 触发关闭 Action，传入当前 Toast 的 ID
  const dismiss = () => dispatch({ type: "DISMISS_TOAST", toastId: id })

  /*派发 ADD_TOAST Action */
  dispatch({
    type: "ADD_TOAST",
    toast: {
      ...props, // ① 用户传入的配置
      id,  // ② 生成的唯一 ID
      open: true, // ③ 默认打开 Toast 默认是显示状态、 设置为 true 让通知立即出现
      onOpenChange: (open) => {  // onOpenChange - 状态变化回调 ④ 监听打开状态变化
        // Toast 被关闭（用户点击 ×）或者 Toast 自动关闭（超时）时，  当 open 变为 false 时，自动调用 dismiss() 从队列移除
        // 可用于 点击 Toast 上的关闭按钮 或 自动超时关闭
        if (!open) dismiss()
      },
    },
  })

  return {
    id: id, // Toast 的唯一标识
    dismiss, // 手动关闭这个 Toast
    update, // 更新这个 Toast 的内容
  }
}

// useToast Hook
function useToast() {
  // 1、初始化：从 memoryState 读取当前 Toast 列表
  const [state, setState] = React.useState<State>(memoryState)

  // 2、订阅：useEffect 中将 setState 注册到 listeners
  React.useEffect(() => {
    listeners.push(setState) // 将 setState 函数存入 listeners 数组
    return () => {
      // 4、清理：组件卸载时从 listeners 中移除
      const index = listeners.indexOf(setState)
      if (index > -1) {
        listeners.splice(index, 1)
      }
    }
  }, [state])

  // 3、更新：任何 dispatch 调用会通知所有订阅者更新

  return {
    ...state,
    toast,
    dismiss: (toastId?: string) => dispatch({ type: "DISMISS_TOAST", toastId }),
  }
}
/*完整工作流程
1. 订阅阶段（多个组件调用 useToast）
  // 组件 A
  const { toast } = useToast()  // → 将自己的 setState 注册到 listeners

  // 组件 B
  const { toast } = useToast()  // → 也将自己的 setState 注册到 listeners

// 现在 listeners = [setStateA, setStateB] 

2. 触发更新（某个组件调用 toast）
  // 组件 C 中
  toast({ title: "Hello" })

  // 内部调用 dispatch
  function dispatch(action: Action) {
    memoryState = reducer(memoryState, action)
    
    // 👇 遍历所有订阅者，通知它们状态变化
    listeners.forEach((listener) => {
      listener(memoryState)  // 调用 setStateA, setStateB, ...
    })
  }

  3. 同步更新
    dispatch 触发
        ↓
    listeners.forEach
        ↓
    setStateA(newState)  → 组件 A 重新渲染，显示 Toast
    setStateB(newState)  → 组件 B 重新渲染，显示 Toast
    setStateC(newState)  → 组件 C 重新渲染，显示 Toast
    结果：所有使用 useToast 的组件都同步显示相同的 Toast 列表。

*/

export { useToast, toast }


/*┌─────────────────────────────────────────────────────────┐
│                      useToast()                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │  调用 toast({ title, description })              │    │
│  │        ↓                                        │    │
│  │  dispatch(ADD_TOAST) → 添加到队列               │    │
│  │        ↓                                        │    │
│  │  自动显示 Toast 通知                            │    │
│  │        ↓                                        │    │
│  │  延迟后 dispatch(DISMISS_TOAST) → 关闭          │    │
│  │        ↓                                        │    │
│  │  dispatch(REMOVE_TOAST) → 从队列移除            │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
用户调用 toast()
    ↓
genId() 生成唯一 ID
    ↓
dispatch(ADD_TOAST) → 添加到 state
    ↓
listeners 通知所有订阅者
    ↓
UI 渲染 Toast（显示在屏幕角落）
    ↓
TOAST_REMOVE_DELAY 后或用户点击关闭
    ↓
dispatch(DISMISS_TOAST) → open: false（触发动画）
    ↓
addToRemoveQueue() 安排删除
    ↓
TOAST_REMOVE_DELAY 后（约 16.7 分钟）
    ↓
dispatch(REMOVE_TOAST) → 从 state 移除
    ↓
UI 更新，Toast 从 DOM 消失


函数/变量	   作用	                类比
reducer	   管理 Toast 的增删改	 类似 Redux 的 reducer
dispatch	  触发状态更新	       类似 Redux 的 dispatch
toast()	    创建并显示 Toast	   类似 alert() 但更美观
useToast()	在组件中使用 Toast	 类似 useSelector + useDispatch
listeners	  订阅状态变化	       类似 React Context 的订阅机制
addToRemoveQueue	延迟删除	     类似 setTimeout 清理

一句话总结：这是一个基于 Reducer 模式实现的高性能 Toast 通知系统，支持创建、更新、关闭和移除，
通过发布-订阅机制让多个组件共享 Toast 状态，并设计了延迟删除队列来支持平滑的关闭动画。


import { useToast } from "@/hooks/use-toast"

const MyComponent = () => {
  const { toast } = useToast()

  const showSuccess = () => {
    toast({
      title: "✅ 操作成功",
      description: "数据已保存到区块链",
      action: <button onClick={() => console.log("撤销")}>撤销</button>,
    })
  }

  const showError = () => {
    toast({
      title: "❌ 操作失败",
      description: "请检查网络连接后重试",
      variant: "destructive",  // 红色样式
    })
  }

  return (
    <div>
      <button onClick={showSuccess}>成功</button>
      <button onClick={showError}>失败</button>
    </div>
  )
}
  
***********************************************************************
用户操作：
  const toastInstance = toast({
    title: "交易确认中",
    description: "请等待区块链确认...",
    duration: 5000
  })

执行过程： 
  1. genId() → "1"

  2. dispatch({
      type: "ADD_TOAST",
      toast: {
        title: "交易确认中",
        description: "请等待区块链确认...",
        id: "1",
        open: true,
        onOpenChange: (open) => { if (!open) dismiss() }
      }
    })

  3. Reducer 处理 ADD_TOAST
    → 新 Toast 添加到 state.toasts 数组

  4. 所有订阅者收到通知 → UI 重新渲染
    → Toast 出现在屏幕上

  5. 5 秒后 (duration: 5000)
    → 内部调用 dismiss()
    → open: false
    → onOpenChange 触发
    → dismiss() 再次调用
    → DISMISS_TOAST Action
    → REMOVE_TOAST Action (延迟后)
    → Toast 从 DOM 移除*/
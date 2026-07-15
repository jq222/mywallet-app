// TestSelect.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useState } from "react"

export const TestSelect = () => {
  const [value, setValue] = useState("ERC20")

  console.log("当前选中值:", value)  // ← 调试日志

  return (
    <div className="p-8 border-2 border-red-500 min-h-[200px]">
      <h3 className="mb-4">Select 测试</h3>
      <Select value={value} onValueChange={(val) => setValue(val)}>
        <SelectTrigger className="w-[200px] bg-white">
          <SelectValue placeholder="选择类型" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ERC20">ERC-20</SelectItem>
          <SelectItem value="ERC721">ERC-721</SelectItem>
          <SelectItem value="ERC1155">ERC-1155</SelectItem>
        </SelectContent>
      </Select>
      <p className="mt-4 text-sm text-gray-500">当前值: {value}</p>
    </div>
  )
}
// 用于为 crypto-js 库的 AES 模块提供类型定义。它告诉 TypeScript 编译器 AES 对象有哪些方法和参数。
// 类型声明 声明 crypto-js 模块的类型
declare module 'crypto-js' {
  // 导出一个名为 AES 的常量
  export const AES: {
    encrypt: (message: string, key: string) => { toString: () => string }; // AES 加密方法  将加密结果直接转为字符串（默认 Base64 编码）
    decrypt: (ciphertext: string, key: string) => { toString: (encoding: any) => string }; // AES 解密方法  将解密结果按指定编码转为字符串。
  };

  // 哈希函数
  export const SHA256: (message: string) => { toString: () => string };

  // 编码模块
  export const enc: {
    Utf8: any;
  };
}
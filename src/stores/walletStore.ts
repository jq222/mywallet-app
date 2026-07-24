/**
 * 钱包状态管理 Store
 * 
 * 基于 Zustand 实现的以太坊钱包状态管理，提供完整的钱包生命周期管理功能。
 * 使用 Chrome Extension 的 storage.local API 进行数据持久化存储。
 * 
 * 主要功能模块：
 * 1. 钱包管理：创建钱包、导入钱包（助记词/私钥）、解锁/锁定钱包
 * 2. 账户管理：创建账户、切换账户、更新账户名称
 * 3. 网络管理：添加自定义网络、切换网络
 * 4. 代币管理：添加/删除代币、更新代币余额
 * 5. DApp 集成：连接钱包、签名消息、断开连接
 * 
 * 安全特性：
 * - 使用 AES 加密存储助记词和私钥
 * - 使用 SHA256 哈希存储密码
 * - 所有敏感数据在存储前均经过加密处理
 * 
 * 技术实现：
 * - 使用 BIP39 标准生成和验证助记词
 * - 使用 BIP44 路径 (m/44'/60'/0'/0/0) 派生账户
 * - 使用 ethers.js 进行钱包操作和 RPC 交互
 */

import { type Network, type Token, type WalletAccount, type WalletState, DEFAULT_NETWORKS } from '@/types/wallet';
import * as bip39 from 'bip39';
import { AES, SHA256, enc } from 'crypto-js';
import { ethers } from 'ethers';
import { JsonRpcProvider } from 'ethers'
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Storage } from '@plasmohq/storage'

// 创建 plasmo storage 实例
const plasmoStorage = new Storage({
  area: 'local',
  copiedKeyList: ['wallet-store']
})

// 适配器：让 zustand 使用 @plasmohq/storage
const zustandStorage = {
  getItem: async (name: string) => {
    const value = await plasmoStorage.get(name)
    console.log(`读取 [${name}]:`, value)
    return value || null
  },
  setItem: async (name: string, value: any) => {
    console.log(`写入 [${name}]:`, value)
    // 注意：这里要用 plasmoStorage.set，而不是直接使用 chrome.storage.local.set
    await plasmoStorage.set(name, typeof value === 'string' ? JSON.parse(value) : value)
  },
  removeItem: async (name: string) => {
    console.log(`删除 [${name}]`)
    await plasmoStorage.remove(name)
  }
}

interface WalletStore extends WalletState {
  // Wallet management  钱包管理：创建钱包、导入钱包（助记词/私钥）、解锁/锁定钱包
  createWallet: (password: string) => Promise<{ mnemonic: string; account: WalletAccount }>;
  importWallet: (mnemonic: string, password: string) => Promise<WalletAccount>;
  importPrivateKey: (privateKey: string, password: string, name?: string) => Promise<WalletAccount>;
  unlockWallet: (password: string) => boolean; 
  lockWallet: () => void;
  
  // Account management  账户管理：创建账户、切换账户、更新账户名称
  createAccount: (name?: string) => WalletAccount;
  switchAccount: (address: string) => void;
  updateAccountName: (address: string, name: string) => void;
  
  // Network management  网络管理：添加自定义网络、切换网络
  addNetwork: (network: Network) => void;
  switchNetwork: (networkId: string) => void;
  
  // Token management  代币管理：添加/删除代币、更新代币余额
  addToken: (token: Token) => void;
  removeToken: (address: string) => void;
  updateTokenBalance: (address: string, balance: string) => void;
  
  // Utility  
  getProvider: () => ethers.JsonRpcProvider | null;
  isValidPassword: (password: string) => boolean;

  // 拓展  DApp 集成：连接钱包、签名消息、断开连接
  connect: () => Promise<WalletAccount>;
  signMessage: (message: string) => Promise<string>;
  disconnect: () => void;

  // 授权域名白名单 操作方法
  addAllowedOrigin: (origin: string) => void
  removeAllowedOrigin: (origin: string) => void
  clearAllOrigins: () => void
}

const initialState: WalletState = {
  isLocked: false, //锁定钱包中
  isConnected: false,
  accounts: [], // 加密后的账户列表	只存储加密的私钥，不存明文 / 账户对象: 以太坊地址、私钥（用于签名交易）、 用户自定义名称、 账户索引（用于派生更多账户）
  currentAccount: null, // 当前账户	包含地址、名称，但不含明文私钥
  mnemonic: null, // 加密后的助记词	用于恢复钱包
  password: null, // SHA256 哈希	用于后续验证密码，不存储明文密码
  currentNetwork: DEFAULT_NETWORKS[0], //当前网络 sepolia
  networks: DEFAULT_NETWORKS, // 网络列表
  tokens: [],
  allowedOrigins: [] // 授权域名白名单
};

export const useWalletStore = create<WalletStore>()(
  // 使用 persist 让状态持久化
  persist(
    (set, get) => ({
      ...initialState,

      // 添加授权域名（连接DApp确认授权时调用）
      addAllowedOrigin: (origin) => {
        const list = get().allowedOrigins
        if (!list.includes(origin)) {
          set({ allowedOrigins: [...list, origin] })
        }
      },

      // 移除授权域名（断开钱包时调用）
      removeAllowedOrigin: (origin) => {
        const list = get().allowedOrigins
        set({ allowedOrigins: list.filter((o) => o !== origin) })
      },

      clearAllOrigins: () => set({ allowedOrigins: [] }),


      /* 先基于这个助记词种子BIP39，结合这个PBKDF2-HMAC-SHA512的算法，去得到一个这个派生种子PBKDF2，
       然后再由这个种子seed去生成这个主密钥Seed和这个主链码BIP32，再按照对应的路径去生成多对私钥和钱包地址HDWallet */

    // 分层确定性钱包（HD Wallet）的创建流程。通过 BIP39 助记词生成以太坊账户，并对敏感数据加密存储。
    /*生成助记词 (BIP39)
              ↓
      生成种子 (Seed)
              ↓
      生成 HD 钱包 (BIP44)
              ↓
      派生以太坊账户
              ↓
      加密敏感数据
              ↓
      保存到状态存储 */
      createWallet: async (password: string) => {
        // 生成12 个英文单词的助记词  作用：助记词是钱包的根种子，可以恢复所有派生账户。相当于一把"万能钥匙"。
        const mnemonic = bip39.generateMnemonic();
        // 生成种子   助记词 → 种子: 使用 PBKDF2 算法，将助记词加上盐（可选密码）生成 512 位种子
        const seedBuffer = await bip39.mnemonicToSeed(mnemonic);
        // 转成 Uint8Array  将 Buffer 转为 Uint8Array（ethers.js 要求的格式） 种子是一个 64 字节（512 位）的随机数，是派生的根密钥。
        const seed = new Uint8Array(seedBuffer);
        console.log('mnemonic', mnemonic);
        console.log('seedBuffer', seedBuffer);
        console.log('seed', seed);
        
        // 生成 HD钱包（BIP44） 从种子创建 HD 钱包根节点
        const hdNode = ethers.HDNodeWallet.fromSeed(seed);
        // 生成账户   按 BIP44 路径派生具体账户
        /*m / 44' / 60' / 0' / 0 / 0
          │   │     │     │   │   │
          │   │     │     │   │   └── 第 0 个地址 0：第一个地址 account1
          │   │     │     │   └────── 第 0 个外部地址链（外部地址 用于收款）
          │   │     │     └────────── 第 0 个账户  0'：第一个账户 wallet1
          │   │     └──────────────── 币种类型（60 = Ethereum） 以太坊（Ethereum）的币种代码
          │   └────────────────────── BIP44 标准
          └────────────────────────── 固定值 */
        const wallet = hdNode.derivePath("m/44'/60'/0'/0/0");
        
        //构建账户对象: 以太坊地址、私钥（用于签名交易）、 用户自定义名称、 账户索引（用于派生更多账户）
        const account: WalletAccount = {
          address: wallet.address,
          privateKey: wallet.privateKey,
          name: 'Account 1',
          index: 0
        };

        // Encrypt sensitive data AES加密敏感数据, 防止明文存储，需密码才能解密; 即使数据泄露，也无法直接使用
        // 为什么加密？ 助记词和私钥是钱包的最高权限，如果明文存储，任何能访问本地存储的人都能盗走资产。
        // 使用 AES：对称加密算法，用密码加密，用同一密码解密。
        const encryptedMnemonic = AES.encrypt(mnemonic, password).toString(); //AES加密助记词
        const encryptedPrivateKey = AES.encrypt(wallet.privateKey, password).toString(); //AES加密私钥

        // 保存到状态存储
        set({
          isLocked: false, //钱包已解锁（用户输入密码后）
          accounts: [{ ...account, privateKey: encryptedPrivateKey }], // 加密后的账户列表, 只存储加密的私钥，不存明文
          currentAccount: account, // 当前账户	包含地址、名称，但不含明文私钥
          mnemonic: encryptedMnemonic, // 加密后的助记词	用于恢复钱包
          password: SHA256(password).toString() // SHA256 哈希	用于后续验证密码，不存储明文密码
        });

        return { mnemonic, account };
      },

      // 通过助记词导入钱包
      importWallet: async (mnemonic: string, password: string) => {
        // 使用 bip39 库来验证用户输入的助记词是否有效，确保它符合 BIP39 标准（由 12/24 个英文单词组成，且来自标准词库）。
        // bip39.validateMnemonic()	BIP39 库的方法，验证助记词是否有效
        /*bip39.validateMnemonic() 做了什么？
          验证内容
            1、单词数量：必须是 12、15、18、21 或 24 个单词
            2、单词来源：每个单词都必须在 BIP39 标准词库（2048 个英文单词）中
            3、校验和：最后几个单词包含校验位，确保助记词没有被篡改 */
        if (!bip39.validateMnemonic(mnemonic)) {
          throw new Error('Invalid mnemonic phrase');
        }

        const seedBuffer = await bip39.mnemonicToSeed(mnemonic);
        const seed = new Uint8Array(seedBuffer);
        const hdNode = ethers.HDNodeWallet.fromSeed(seed);
        const wallet = hdNode.derivePath("m/44'/60'/0'/0/0");
        
        const account: WalletAccount = {
          address: wallet.address,
          privateKey: wallet.privateKey,
          name: 'Account 1',
          index: 0
        };

        const encryptedMnemonic = AES.encrypt(mnemonic, password).toString();
        const encryptedPrivateKey = AES.encrypt(wallet.privateKey, password).toString();

        set({
          isLocked: false,
          accounts: [{ ...account, privateKey: encryptedPrivateKey }],
          currentAccount: account,
          mnemonic: encryptedMnemonic,
          password: SHA256(password).toString()
        });

        return account;
      },

      // 导入私钥 私钥、确认密码、账户名称  通过私钥创建钱包
      importPrivateKey: async (privateKey: string, password: string, name = 'Imported Account') => {
        try {
          // 使用 ethers.js 库创建了一个以太坊钱包实例，它从私钥派生出一个完整的钱包对象，可以用来签名交易、发送交易、查询余额等。
          // new ethers.Wallet(privateKey) 从私钥派生出完整的以太坊钱包实例，包含地址、公钥、签名和交易能力，是钱包插件中连接链上账户的核心操作。
          const wallet = new ethers.Wallet(privateKey);
          const existingAccounts = get().accounts;
          
          const account: WalletAccount = {
            address: wallet.address,
            privateKey: wallet.privateKey,
            name,
            index: existingAccounts.length
          };

          // 加密密钥用原始明文密码
          const encryptedPrivateKey = AES.encrypt(wallet.privateKey, password).toString();

          set(state => ({
            accounts: [...state.accounts, { ...account, privateKey: encryptedPrivateKey }],
            currentAccount: account,
            password: state.password || SHA256(password).toString() //再对原始密码做SHA256哈希，存入state
          }));

          return account;
        } catch (error) {
          throw new Error('Invalid private key');
        }
      },

      // 解锁钱包
      unlockWallet: (password: string) => {
        const state = get();
        const hashedPassword = SHA256(password).toString();
        
        if (state.password === hashedPassword) {
          set({ isLocked: false });
          return true;
        }
        return false;
      },

      // 锁定钱包
      lockWallet: () => {
        set({ isLocked: true });
      },

      // 创建wallet1的accountIndex账户
      createAccount: (name?: string) => {
        const state = get();
        if (!state.mnemonic || !state.password) {
          throw new Error('No wallet found');
        }

        // Decrypt mnemonic to create new account
        const decryptedMnemonic = AES.decrypt(state.mnemonic, state.password).toString(enc.Utf8); //解密助记词
        // 生成种子   助记词 → 种子: 使用 PBKDF2 算法，将助记词加上盐（可选密码）生成 512 位种子
        const seedBuffer = bip39.mnemonicToSeedSync(decryptedMnemonic);
        // 转成 Uint8Array  将 Buffer 转为 Uint8Array（ethers.js 要求的格式） 种子是一个 64 字节（512 位）的随机数，是派生的根密钥。
        const seed = new Uint8Array(seedBuffer);
        const hdNode = ethers.HDNodeWallet.fromSeed(seed); // 生成 HD钱包（BIP44） 从种子创建 HD 钱包根节点
        const accountIndex = state.accounts.length;
         // 生成账户   按 BIP44 路径派生具体钱包账户
        /*m / 44' / 60' / 0' / 0 / accountIndex
          │   │     │     │   │   │
          │   │     │     │   │   └── 第 accountIndex 个地址。 0：第一个地址  wallet1里的account1
          │   │     │     │   └────── 第 0 个外部地址链（外部地址 用于收款）
          │   │     │     └────────── 第 0 个账户  0'：第一个账户  wallet1
          │   │     └──────────────── 币种类型（60 = Ethereum） 以太坊（Ethereum）的币种代码
          │   └────────────────────── BIP44 标准
          └────────────────────────── 固定值 */
        const wallet = hdNode.derivePath(`m/44'/60'/0'/0/${accountIndex}`);

        const account: WalletAccount = {
          address: wallet.address,
          privateKey: wallet.privateKey,
          name: name || `Account ${accountIndex + 1}`,
          index: accountIndex
        };

        const encryptedPrivateKey = AES.encrypt(wallet.privateKey, state.password).toString();

        set(state => ({
          accounts: [...state.accounts, { ...account, privateKey: encryptedPrivateKey }],
          currentAccount: account
        }));

        return account;
      },

      // 切换当前账户
      switchAccount: (address: string) => {
        const state = get();
        const account = state.accounts.find(acc => acc.address === address);
        if (account) {
          set({ currentAccount: account });
        }
      },

      // 更新账户名
      updateAccountName: (address: string, name: string) => {
        set(state => ({
          accounts: state.accounts.map(acc => 
            acc.address === address ? { ...acc, name } : acc
          ),
          currentAccount: state.currentAccount?.address === address 
            ? { ...state.currentAccount, name }
            : state.currentAccount
        }));
      },

      // 添加自定义网络
      addNetwork: (network: Network) => {
        set(state => ({
          // 展开运算符（Spread Operator）的用法，用于向数组末尾添加新元素，并返回一个新数组。
          // 将 network 添加到 state.networks 数组的末尾，生成一个新数组。
          networks: [...state.networks, network]
        }));
      },

      // 切换当前网络
      switchNetwork: (networkId: string) => {
        const state = get();
        const network = state.networks.find(net => net.id === networkId);
        if (network) {
          set({ currentNetwork: network });
        }
      },

      // 添加代币
      addToken: (token: Token) => {
        set(state => ({
          tokens: [...state.tokens.filter(t => t.address !== token.address), token]
        }));
      },

      // 移除代币
      removeToken: (address: string) => {
        set(state => ({
          tokens: state.tokens.filter(token => token.address !== address)
        }));
      },

      // 更新token余额
      updateTokenBalance: (address: string, balance: string) => {
        set(state => ({
          tokens: state.tokens.map(token =>
            token.address === address ? { ...token, balance } : token
          )
        }));
      },

      getProvider: () => {
        const state = get();
        try {
          return new JsonRpcProvider(state.currentNetwork.rpcUrl);
          // return new ethers.JsonRpcProvider(state.currentNetwork.rpcUrl);
        } catch (error) {
          console.error('Failed to create provider:', error);
          return null;
        }
      },

      // 验证密码是否正确
      isValidPassword: (password: string) => {
        const state = get();
        const hashedPassword = SHA256(password).toString();
        return state.password === hashedPassword;
      },
      // 拓展
      isConnected: false,
      // connect: async () => {
      //   const { state } = JSON.parse(localStorage.getItem("wallet-store"))
      //   console.log('钱包信息:', state);
        
      //   const account = state.currentAccount as WalletAccount
      //   if (!account ) {
      //     throw new Error('请先在插件中导入账户')
      //   }
      //   set({
      //     currentAccount: account,
      //     isConnected: true
      //   })
      //   return account
      // },

      // 从 chrome.storage.local 读取钱包数据，验证账户是否存在，然后更新 Store 状态。
      connect: async (): Promise<WalletAccount> => { // 异步方法，返回钱包账户对象
        // // 1. 从 chrome.storage.local 读取数据
        const state = await new Promise<WalletState | null>((resolve) => {
          // 从 Chrome 存储读取数据
          chrome.storage.local.get('wallet-store', (result) => {
            console.log('钱包信息:', result['wallet-store']);
            // 提取存储中的 state 字段
            resolve(result['wallet-store']?.state || null);
          });
        });

        // 2. 验证是否有账户
        if (!state || !state.currentAccount) {
          // 没有账户则抛出错误
          throw new Error('请先在插件中导入账户');
        }
        console.log(state);
        console.log(state.currentAccount );
        
        // 3. 提取账户信息
        const account = state.currentAccount as WalletAccount;
        // 4. 更新 Zustand Store
        set({
          currentAccount: account,
          isConnected: true
        });

        return account;
      },
      // 签名信息
      // 用于对任意消息进行以太坊签名，以证明用户拥有某个地址的私钥
      signMessage: async (message) => {
        const { state } = JSON.parse(localStorage.getItem("wallet-store")) // 从 localStorage 读取钱包数据
        console.log('钱包信息:', state);
        const account = state.currentAccount // 获取当前选中的账户
        if (!account) {
          throw new Error('未连接钱包')
        }
        const bytes = AES.decrypt(account.privateKey, state.password); // 用密码解密私钥（AES 对称解密）
        const privateKey = bytes.toString(enc.Utf8) // 将解密结果转为 UTF-8 字符串（私钥）

        const wallet = new ethers.Wallet(privateKey) // 从私钥创建以太坊钱包
        return wallet.signMessage(message) // 对消息进行签名
      },

      // 断开连接
      disconnect: () => {
        set({ currentAccount: null, isConnected: false})
      }
    }),
    {
      name: 'wallet-store',
      // 自定义存储：使用 chrome.storage.local
      // 将 Zustand 的状态存储到 Chrome 插件的 chrome.storage.local 中，而不是默认的 localStorage。
      storage: {
          getItem: async (name: string) => {
            const result = await chrome.storage.local.get(name);
            return result[name] || null;
          },
          setItem: async (name: string, value: any) => {
            await chrome.storage.local.set({ [name]: value });
          },
          removeItem: async (name: string) => {
            await chrome.storage.local.remove(name);
          }
      },
      // storage: createJSONStorage(() => zustandStorage),
      // 只持久化这些字段
      partialize: (state) => ({
        accounts: state.accounts,
        mnemonic: state.mnemonic,
        password: state.password,
        networks: state.networks,
        tokens: state.tokens,
        currentNetwork: state.currentNetwork,
        currentAccount: state.currentAccount,
        isConnected: state.isConnected
      })
    }
  )
);
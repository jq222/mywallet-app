import React, { useState, useEffect } from "react";
import "../style.css";
import { useWalletStore } from '@/stores/walletStore';
const WALLET_READY = 'WALLET_READY'

const AuthorizePage = () => {
    const { currentAccount, accounts, isLocked } = useWalletStore();
    const [activeTab, setActiveTab] = useState<"account" | "permission">("account");
    const [origin, setOrigin] = useState('localhost');
    const [currentReqId, setCurrentReqId] = useState('');

      useEffect(() => {
            const params = new URLSearchParams(window.location.search);
            console.log('params=',params, params.get('origin'), new URL(params.get('origin')), new URL(params.get('origin')).hostname)
            const currentReqId = params.get('reqId')
            setCurrentReqId(currentReqId)
            setOrigin(new URL(params.get('origin')).hostname || 'localhost');
            // setRequestId(params.get('requestId') || '');

            // 获取钱包账户列表
            // chrome.storage.local.get('wallet-store', (result) => {
            // const data = result['wallet-store'];
            // if (data?.address) {
            //     setAccounts([
            //     {
            //         address: data.address,
            //         balance: data.balance || '0.00',
            //         name: data.name || 'Account 1',
            //     },
            //     ]);
            // } else {
            //     // 模拟数据（开发测试用）
            //     setAccounts([
            //     {
            //         address: '0x246e3415Bb57907e2C8bE04BF106927f9800B6D9',
            //         balance: '0.00',
            //         name: 'Account 1',
            //     },
            //     ]);
            // }
            // });
        }, []);

  // 取消连接，关闭授权页
  const handleCancel = () => {
    window.close();
  };

  // 确认连接，通知 Background 完成授权握手
  const handleConnect = async () => {
    const params = new URLSearchParams(window.location.search);
    const origin = params.get('origin');
  
    await chrome.runtime.sendMessage({
        type: WALLET_READY,
        reqId: currentReqId,
        method: 'auth_connect',
        data: {account: {address: currentAccount.address}, origin}
      });
    window.close();
  };

  return (
    <div className="w-full h-screen bg-white flex flex-col items-center px-6 pt-8">
      {/* 顶部网站标识 */}
      <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mb-4">
        <span className="text-gray-700 font-medium"> {origin.charAt(0).toUpperCase()}</span>
      </div>

      {/* 网站名称 */}
      <h1 className="text-2xl font-bold text-black mb-2">{origin}</h1>
      <p className="text-gray-500 text-sm mb-8">此网站想要：</p>

      {/* 标签栏 */}
      <div className="w-full max-w-md flex border-b border-gray-200 mb-6">
        <button
          onClick={() => setActiveTab("account")}
          className={`flex-1 pb-3 text-base font-medium ${
            activeTab === "account"
              ? "text-black border-b-2 border-black"
              : "text-gray-500"
          }`}
        >
          账户
        </button>
        <button
          onClick={() => setActiveTab("permission")}
          className={`flex-1 pb-3 text-base font-medium ${
            activeTab === "permission"
              ? "text-black border-b-2 border-black"
              : "text-gray-500"
          }`}
        >
          权限
        </button>
      </div>

      {/* 账户列表区域 */}
      {activeTab === "account" && (
        <div className="w-full max-w-md space-y-4">
          {/* 选中账户卡片 */}
          <div className="bg-gray-100 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-orange-500 flex items-center justify-center">
                <span className="text-white text-sm">⬜</span>
              </div>
              <div>
                <p className="text-blue-600 font-medium text-lg">{currentAccount.name}</p>
                <p className="text-gray-500 text-sm">MetaNodeWallet 1</p>
              </div>
            </div>
            <p className="text-gray-700 font-medium">US$0.00</p>
          </div>

          {/* 编辑账户入口 */}
          {/* <button className="flex items-center gap-2 text-blue-600 text-base">
            <span className="text-xl">📝</span>
            编辑账户
          </button> */}
        </div>
      )}

      {/* 权限占位区域 */}
      {activeTab === "permission" && (
        <div className="w-full max-w-md py-10 text-center text-gray-400">
          暂无特殊权限申请
        </div>
      )}

      {/* 底部操作按钮 */}
      <div className="mt-auto w-full max-w-md pb-8 flex gap-4">
        <button
          onClick={handleCancel}
          className="flex-1 py-3 rounded-xl bg-gray-100 text-black font-medium text-base"
        >
          取消
        </button>
        <button
          onClick={handleConnect}
          className="flex-1 py-3 rounded-xl bg-black text-white font-medium text-base"
        >
          连接
        </button>
      </div>
    </div>
    )

};



export default AuthorizePage;
import React, { useState, useEffect } from "react";
import "../style.css";
import { useWalletStore } from '@/stores/walletStore';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import CryptoJS from 'crypto-js';

const WALLET_READY = 'WALLET_READY'

const AuthTransactionPage = () => {
    const { currentAccount, currentNetwork, isValidPassword, accounts, isLocked } = useWalletStore();
    const [activeTab, setActiveTab] = useState<"account" | "permission">("account");
    const [origin, setOrigin] = useState('');
    const [protocol, setProtocol] = useState('');
    const [formatTo, setFormatTo] = useState('');
    const [currentReqId, setCurrentReqId] = useState('');
    const [showInfo, setShowInfo] = useState(false);
    const [password, setPassword] = useState('');
    const [gasEth, setGasEth] = useState('')
    const { toast } = useToast();

      useEffect(() => {
          const params = new URLSearchParams(window.location.search);
          const origin = new URL(params.get('origin'));
          const formatTo = params.get('formatTo')
          const totalFeeEth = params.get('totalFeeEth')
          setFormatTo(formatTo)
          setGasEth(totalFeeEth)

          console.log('params=',params, new URL(params.get('origin')))
          const currentReqId = params.get('reqId')
          setCurrentReqId(currentReqId)
          setOrigin(origin.host);
          setProtocol(origin.protocol)
      }, []);

  // 取消连接，关闭授权页
  const handleCancel = () => {
    window.close();
  };

  // 确认交易，通知 Background 完成授权握手
  const handleConfirm = async () => {
    if (!password) {
      toast({
        title: "请输入密码",
        variant: "destructive"
      });
      return;
    }

    if (!isValidPassword(password)) {
      toast({
        title: "密码错误",
        description: "请检查您的密码",
        variant: "destructive"
      });
      return;
    }

    if (!currentAccount) return;
    // 解密私钥
    const decryptedPrivateKey = CryptoJS.AES.decrypt(
      currentAccount.privateKey,
      password
    )
    const stringKey = decryptedPrivateKey.toString(CryptoJS.enc.Utf8);

    await chrome.runtime.sendMessage({
        type: WALLET_READY,
        reqId: currentReqId,
        method: 'auth_transaction',
        data: {password}
      });
    window.close();
  };

 

  return ( <div className="min-h-screen bg-white max-w-md mx-auto flex flex-col">
      {/* 顶部导航栏 */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <button className="text-gray-500">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="text-gray-500">1 of 3</span>
          <button className="text-gray-500">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
        <button className="text-red-500 font-medium px-3 py-1 rounded-lg border border-red-100 bg-red-50">
          拒绝全部
        </button>
      </div>

      {/* 钱包头部信息 */}
      <div className="flex items-center justify-between p-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-500 rounded-xl flex items-center justify-center">
            <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M3 3h18v18H3V3zm16 16V5H5v14h14zM7 7h4v4H7V7zm6 0h4v4h-4V7zm-6 6h4v4H7v-4zm6 0h4v4h-4v-4z" />
            </svg>
          </div>
          <h2 className="text-2xl font-medium text-gray-900">{currentAccount.name}</h2>
        </div>
        <div className="flex gap-4">
          <button className="text-gray-700">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </button>
          <button className="text-gray-700" onClick={()=> setShowInfo(!showInfo)}>
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>

      

      {/* 交易请求主体区域 */}
      <div className="flex-1 px-5 mt-6">
        <h1 className="text-3xl font-bold text-center text-gray-900 mb-8">交易请求</h1>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">确认密码</Label>
          <Input
            id="confirmPassword"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="输入钱包密码"
          />
        </div>

        {/* 交易信息列表 */}
        <div className="space-y-5">
          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>预计变化</span>
            </div>
            <span className="text-gray-700 text-xl">不可用</span>
          </div>

          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>网络</span>  
            </div>
            <span className="text-gray-900 text-xl">{currentNetwork.id}</span>
          </div>

          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>请求来自</span>
              
            </div>
            <div className="flex items-center gap-2">
              {protocol==="http:"} && (<span className="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded font-medium">⚠ HTTP</span>)
              <span className="text-gray-900 text-xl">{origin}</span>
            </div>
          </div>

          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>正在与下述内容交互：</span>
            </div>
            <span className="text-gray-900 text-xl">{formatTo}</span>
          </div>

          {/* <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>方法</span>
              
            </div>
            <span className="text-gray-900 text-xl">{method}</span>
          </div> */}

          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 text-xl">
              <span>网络费</span>
            </div>
            <span className="text-gray-900 text-xl">✍️ &lt; {gasEth} {currentNetwork.id}{currentNetwork.symbol}</span>
          </div>

          {/* <div className="flex justify-between items-center py-3">
            <span className="text-gray-500 text-xl">速度</span>
            <span className="text-gray-700 text-xl">市场 ~12 秒</span>
          </div> */}
        </div>
      </div>

      {/* 底部操作按钮 */}
      <div className="p-5 flex gap-4 mt-auto">
        <button className="flex-1 py-3 text-base font-medium text-gray-800 bg-gray-50 rounded-xl border border-gray-200"
         onClick={handleCancel}>
          取消
        </button>
        <button className="flex-1 py-3 text-base font-medium text-white bg-black rounded-xl" 
        onClick={handleConfirm}>
          确认
        </button>
      </div>
    </div>
  )
};



export default AuthTransactionPage;
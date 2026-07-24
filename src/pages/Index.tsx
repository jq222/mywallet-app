import { WalletDashboard } from '@/components/wallet/WalletDashboard';
import { WalletSetup } from '@/components/wallet/WalletSetup';
import { WalletUnlock } from '@/components/wallet/WalletUnlock';
import { useWalletStore } from '@/stores/walletStore';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';

const Index = () => {
  const { accounts, isLocked } = useWalletStore();
  const { toast } = useToast();
  
  useEffect(()=>{
    console.log('message.data1')
    const msgHandler = (message) => {
      if (message.type === 'TX_STATUS_UPDATE') {
        console.log('message.data',message)
        const { hash, status, message: msg } = message.data;
        switch (status) {
          case 'pending':
            toast({
              title: "交易状态",
              description: msg
            });
            break;
          case 'confirmed':
            toast({
              title: "交易状态",
              description: msg
            });
            break;
          case 'failed':
            toast({
              title: "交易状态",
              description: msg,
              variant: "destructive"
            });
            break;
        }
      }
    }

    // 2. 监听来自 Background 的消息
    chrome.runtime.onMessage.addListener(msgHandler);
    return () => chrome.runtime.onMessage.removeListener(msgHandler);
  },[])

  // 如果没有账户，显示设置页面
  if (accounts.length === 0) {
    return <WalletSetup />;
  }
  
  // 如果钱包被锁定，显示解锁页面
  if (isLocked) {
    return <WalletUnlock />;
  }
  
  // 显示钱包主界面
  return <WalletDashboard />;
};

export default Index;

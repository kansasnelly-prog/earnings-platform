import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Activity, 
  Zap, 
  ShieldCheck, 
  Loader2, 
  Wallet, 
  ArrowRight, 
  Clock, 
  Cpu, 
  Network, 
  Users, 
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Server,
  Lock,
  Unlock
} from 'lucide-react';
import { 
  TonConnectButton, 
  useTonAddress, 
  useTonConnectUI,
  useTonWallet 
} from '@tonconnect/ui-react';

// Constants
const UNLOCK_DURATION = 20 * 60 * 1000; // 20 minutes in ms
const TICK_RATE = 0.000145; // GRAM per second
const GRAM_USD_RATE = 1.35;

type SubTab = 'miner' | 'nodes' | 'mlm';

export default function CyberNodeDashboard() {
  const userAddress = useTonAddress();
  const wallet = useTonWallet();
  const [tonConnectUI] = useTonConnectUI();
  
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('miner');
  const [minedBalance, setMinedBalance] = useState(0);
  const [unlockTime, setUnlockTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isMining, setIsMining] = useState(true);
  const [transactions, setTransactions] = useState<any[]>([]);

  // Load state from localStorage
  useEffect(() => {
    if (userAddress) {
      const savedBalance = localStorage.getItem(`cybernode_balance_${userAddress}`);
      const savedUnlockTime = localStorage.getItem(`cybernode_unlock_${userAddress}`);
      
      if (savedBalance) setMinedBalance(parseFloat(savedBalance));
      if (savedUnlockTime) {
        const ut = parseInt(savedUnlockTime);
        if (ut > Date.now()) {
          setUnlockTime(ut);
        } else {
          setUnlockTime(null);
        }
      } else if (!savedUnlockTime && parseFloat(savedBalance || '0') > 0) {
        // If we have balance but no unlock time, start one
        const newUnlock = Date.now() + UNLOCK_DURATION;
        setUnlockTime(newUnlock);
        localStorage.setItem(`cybernode_unlock_${userAddress}`, newUnlock.toString());
      }
    }
  }, [userAddress]);

  // Persist balance
  useEffect(() => {
    if (userAddress && minedBalance > 0) {
      localStorage.setItem(`cybernode_balance_${userAddress}`, minedBalance.toString());
    }
  }, [minedBalance, userAddress]);

  // Mining tick
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isMining && userAddress) {
      interval = setInterval(() => {
        setMinedBalance(prev => prev + TICK_RATE);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isMining, userAddress]);

  // Timer tick
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (unlockTime) {
      interval = setInterval(() => {
        const remaining = Math.max(0, unlockTime - Date.now());
        setTimeLeft(remaining);
        if (remaining === 0) {
          setUnlockTime(null);
          clearInterval(interval);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [unlockTime]);

  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleWithdraw = useCallback(async () => {
    if (!userAddress || minedBalance <= 0 || unlockTime) return;
    
    // In a real app, this would trigger a TON transaction or a backend request
    // For now, we simulate the withdrawal
    const tx = {
      id: Math.random().toString(36).substring(7),
      amount: minedBalance,
      status: 'pending',
      timestamp: new Date().toISOString(),
      hash: '0x' + Math.random().toString(16).substring(2, 42)
    };
    
    setTransactions(prev => [tx, ...prev]);
    setMinedBalance(0);
    const newUnlock = Date.now() + UNLOCK_DURATION;
    setUnlockTime(newUnlock);
    localStorage.setItem(`cybernode_balance_${userAddress}`, '0');
    localStorage.setItem(`cybernode_unlock_${userAddress}`, newUnlock.toString());
    
    // Simulate TX completion
    setTimeout(() => {
      setTransactions(prev => prev.map(t => t.id === tx.id ? { ...t, status: 'completed' } : t));
    }, 5000);
  }, [userAddress, minedBalance, unlockTime]);

  const subTabs = [
    { id: 'miner', label: 'Miner', icon: Cpu },
    { id: 'nodes', label: 'Nodes', icon: Server },
    { id: 'mlm', label: '7-Tier MLM', icon: Network },
  ];

  return (
    <div className="min-h-screen bg-[#050a14] text-white p-4 md:p-6 font-mono selection:bg-cyan-500/30">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[#0d1322] p-5 rounded-2xl border border-cyan-500/25 mb-6 shadow-[0_0_30px_rgba(6,182,212,0.15)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-orange-600 rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(239,68,68,0.6)]">
            <Activity size={22} strokeWidth={2.5} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-orange-400 tracking-tight">CyberNode TON Cloud</h1>
            <p className="text-[11px] text-gray-400 uppercase tracking-widest">
              High-Performance Mining • 7-Tier Referral • TonKeeper Direct
            </p>
          </div>
        </div>
        
        <div className="flex flex-col md:flex-row items-center gap-3 w-full md:w-auto justify-end">
          <TonConnectButton />
          {userAddress && (
            <span className="text-[11px] px-3 py-1.5 rounded-md font-bold bg-green-500/20 text-green-400 border border-green-500/30">
              {userAddress.slice(0, 4)}...{userAddress.slice(-4)} ✓
            </span>
          )}
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex gap-2 mb-6 bg-[#0d1322] p-1.5 rounded-xl border border-white/5 w-fit">
        {subTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as SubTab)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === tab.id 
                ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' 
                : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left/Main Panel */}
        <div className="lg:col-span-2 space-y-6">
          
          {activeSubTab === 'miner' && (
            <>
              {/* Balance Display */}
              <div className="bg-[#0d1322] p-8 rounded-2xl border border-cyan-500/25 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold ${isMining && userAddress ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isMining && userAddress ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
                    {isMining && userAddress ? 'MINING ACTIVE' : 'MINING PAUSED'}
                  </div>
                </div>

                <div className="text-[10px] text-gray-400 uppercase tracking-[0.2em] mb-2 font-bold">Mined Cloud Balance</div>
                <div className="flex items-baseline gap-3 mb-1">
                  <div className="text-5xl md:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-orange-100 to-yellow-300">
                    {minedBalance.toFixed(6)}
                  </div>
                  <div className="text-lg font-bold text-orange-400/70">GRAM</div>
                </div>
                <div className="text-sm text-gray-500 font-bold mb-8">
                  ≈ ${(minedBalance * GRAM_USD_RATE).toFixed(4)} USD
                </div>

                {/* Progress Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 border-t border-white/5">
                  <div>
                    <div className="text-[9px] text-gray-500 uppercase mb-1">Hash Rate</div>
                    <div className="text-sm font-bold text-cyan-400">42.8 MH/s</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-gray-500 uppercase mb-1">Power Usage</div>
                    <div className="text-sm font-bold text-green-400">0.00W (Cloud)</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-gray-500 uppercase mb-1">Daily Yield</div>
                    <div className="text-sm font-bold text-orange-400">~12.50 GRAM</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-gray-500 uppercase mb-1">Node Level</div>
                    <div className="text-sm font-bold text-purple-400">Lvl 4 Core</div>
                  </div>
                </div>
              </div>

              {/* Withdrawal Control */}
              <div className="bg-[#0d1322] p-6 rounded-2xl border border-orange-500/20">
                <div className="flex flex-col md:flex-row justify-between items-center gap-6">
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-orange-400 mb-1 flex items-center gap-2">
                      <Clock size={16} />
                      Withdrawal Unlock Protocol
                    </h3>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      Rewards must undergo a 20-minute security validation before being broadcast to Tonkeeper.
                    </p>
                  </div>
                  
                  <div className="w-full md:w-auto flex flex-col items-center gap-3">
                    {unlockTime ? (
                      <div className="flex flex-col items-center">
                        <div className="text-2xl font-black text-orange-500 tracking-tighter">
                          {formatTime(timeLeft)}
                        </div>
                        <div className="text-[9px] text-gray-500 font-bold flex items-center gap-1 uppercase">
                          <Lock size={10} /> Validating...
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <div className="text-2xl font-black text-green-500 tracking-tighter uppercase">
                          Unlocked
                        </div>
                        <div className="text-[9px] text-gray-500 font-bold flex items-center gap-1 uppercase">
                          <Unlock size={10} /> Ready to send
                        </div>
                      </div>
                    )}
                    
                    <button
                      onClick={handleWithdraw}
                      disabled={!!unlockTime || minedBalance < 0.1 || !userAddress}
                      className={`w-full md:w-48 py-3 rounded-xl font-black text-xs tracking-widest transition-all ${
                        !unlockTime && minedBalance >= 0.1 && userAddress
                          ? 'bg-gradient-to-r from-orange-500 to-red-600 hover:scale-105 shadow-[0_0_20px_rgba(249,115,22,0.4)] text-white'
                          : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'
                      }`}
                    >
                      {unlockTime ? 'LOCKED' : 'WITHDRAW TO KEEPER'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeSubTab === 'nodes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { name: 'Alpha Core', power: '10 MH/s', cost: 'Free', status: 'Active', color: 'text-green-400' },
                { name: 'Beta Rig', power: '50 MH/s', cost: '5.00 TON', status: 'Upgrade', color: 'text-cyan-400' },
                { name: 'Gamma Node', power: '250 MH/s', cost: '25.00 TON', status: 'Locked', color: 'text-purple-400' },
                { name: 'Delta Matrix', power: '1.2 GH/s', cost: '100.00 TON', status: 'Locked', color: 'text-orange-400' },
              ].map((node, i) => (
                <div key={i} className="bg-[#0d1322] p-5 rounded-2xl border border-white/5 hover:border-orange-500/30 transition-all group">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center group-hover:bg-orange-500/10 transition-all">
                      <Server size={20} className="text-gray-400 group-hover:text-orange-400" />
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${node.status === 'Active' ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-white/5 border-white/10 text-gray-500'}`}>
                      {node.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-white mb-1">{node.name}</h4>
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-gray-500 uppercase">Power:</span>
                    <span className={node.color}>{node.power}</span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] mb-4">
                    <span className="text-gray-500 uppercase">Cost:</span>
                    <span className="text-white">{node.cost}</span>
                  </div>
                  <button className="w-full py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold transition-all border border-white/5 uppercase tracking-widest">
                    Manage Node
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeSubTab === 'mlm' && (
            <div className="space-y-4">
              <div className="bg-[#0d1322] p-6 rounded-2xl border border-orange-500/20">
                <h3 className="text-sm font-bold text-orange-400 mb-4 flex items-center gap-2">
                  <Users size={16} />
                  7-Tier Affiliate Network
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    {[
                      { tier: 1, comm: '10%', users: 0 },
                      { tier: 2, comm: '5%', users: 0 },
                      { tier: 3, comm: '3%', users: 0 },
                      { tier: 4, comm: '2%', users: 0 },
                      { tier: 5, comm: '1%', users: 0 },
                      { tier: 6, comm: '0.5%', users: 0 },
                      { tier: 7, comm: '0.25%', users: 0 },
                    ].map(t => (
                      <div key={t.tier} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5">
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center text-orange-400 font-bold">
                            {t.tier}
                          </span>
                          <span className="text-xs text-gray-300 font-bold">Tier {t.tier} Rewards</span>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] font-black text-orange-400">{t.comm}</div>
                          <div className="text-[8px] text-gray-600 uppercase">{t.users} Nodes</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="bg-black/20 p-5 rounded-xl border border-white/5 flex flex-col justify-center items-center text-center">
                    <TrendingUp size={32} className="text-orange-500/50 mb-3" />
                    <h4 className="text-xs font-bold mb-2">Network Revenue</h4>
                    <div className="text-2xl font-black text-white mb-1">0.000000</div>
                    <div className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">GRAM Earned</div>
                    <button className="mt-6 w-full py-3 bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-xl text-[10px] font-black tracking-widest uppercase transition-all">
                      Copy My Node Link
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Right Panel / Sidebar */}
        <div className="space-y-6">
          
          {/* Stats Card */}
          <div className="bg-gradient-to-br from-orange-600/20 to-red-600/20 p-5 rounded-2xl border border-orange-500/20">
            <h3 className="text-xs font-bold text-orange-400 uppercase tracking-widest mb-4">Global Network Stats</h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-[10px] text-gray-500 uppercase mb-1 font-bold">
                  <span>Total Nodes</span>
                  <span className="text-white">12,482</span>
                </div>
                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                  <div className="h-full bg-orange-500 w-[75%]" />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-gray-500 uppercase mb-1 font-bold">
                  <span>Network Hashrate</span>
                  <span className="text-white">1.84 TH/s</span>
                </div>
                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                  <div className="h-full bg-cyan-500 w-[45%]" />
                </div>
              </div>
              <div className="pt-2">
                <div className="bg-black/30 p-3 rounded-xl border border-white/5">
                  <div className="text-[9px] text-gray-500 uppercase mb-1 font-bold">Last Global Payout</div>
                  <div className="text-xs font-bold text-green-400 flex items-center justify-between">
                    <span>428.52 GRAM</span>
                    <span className="text-[9px] text-gray-600">2m ago</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Transactions Panel */}
          <div className="bg-[#0d1322] p-5 rounded-2xl border border-white/5 h-fit">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <ShieldCheck size={14} />
              Protocol Ledger
            </h3>
            <div className="space-y-3">
              {transactions.length === 0 ? (
                <div className="text-center py-8">
                  <div className="text-[10px] text-gray-600 uppercase font-bold">No Recent Activity</div>
                </div>
              ) : (
                transactions.map(tx => (
                  <div key={tx.id} className="p-3 bg-white/5 rounded-xl border border-white/5 hover:border-orange-500/20 transition-all group">
                    <div className="flex justify-between items-start mb-1">
                      <div className="text-[10px] font-black text-white">{tx.amount.toFixed(4)} GRAM</div>
                      <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase font-black ${tx.status === 'completed' ? 'bg-green-500/20 text-green-400' : 'bg-orange-500/20 text-orange-400 animate-pulse'}`}>
                        {tx.status}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="text-[8px] text-gray-600 font-bold uppercase">{new Date(tx.timestamp).toLocaleTimeString()}</div>
                      <a 
                        href={`https://tonviewer.com/transaction/${tx.hash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[8px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-bold group-hover:translate-x-1 transition-all"
                      >
                        VIEW ON-CHAIN <ExternalLink size={8} />
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
            <button className="w-full mt-4 py-2 text-[9px] font-black text-gray-500 uppercase tracking-widest hover:text-gray-300 transition-all">
              See All History
            </button>
          </div>

          {/* Footer Info */}
          <div className="text-[9px] text-gray-600 text-center space-y-1">
            <div>CyberNode TON Cloud Protocol v2.4.0</div>
            <div>Powered by Tonkeeper • earnings.ink</div>
          </div>

        </div>

      </div>
    </div>
  );
}

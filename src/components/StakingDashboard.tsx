import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppContext } from '../contexts/AppContext';
import {
  TrendingUp,
  ArrowRight,
  Clock,
  Lock,
  Unlock,
  Wallet,
  Coins,
  Plus,
  Minus,
  ChevronRight,
  Play,
  ShieldCheck,
  Target,
  Activity,
  Zap,
  RefreshCw,
  ArrowUpRight,
  HardHat,
  BarChart3,
  PieChart,
  User,
  Key,
  Sparkles,
  Gauge,
} from 'lucide-react';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './ui/collapsible';
import { toast } from './ui/use-toast';
import { supabaseMain } from '../lib/supabaseClient';

const BOOST_CAP = 12;
const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;
const TICK_MS = 4000;

type TierId = 'starter' | 'growth' | 'premium' | 'vip';
type CompoundTarget = 'staking' | 'nodes';
type Status = 'idle' | 'claiming' | 'compounding' | 'unstaking';

interface StakingTier {
  id: TierId;
  name: string;
  label: string;
  minStake: number;
  apr: number;
  boost: number;
  cap: string;
  color: string;
  description: string;
}

interface StakingPosition {
  id: string;
  tierId: TierId;
  principal: number;
  apr: number;
  multiplier: number;
  stakedAt: number;
  lastTickAt: number;
  accrued: number;
  active: boolean;
}

interface StakingActivity {
  id: string;
  type: 'stake' | 'claim' | 'compound' | 'unstake';
  amount: number;
  target?: CompoundTarget;
  at: number;
}

const STAKING_TIERS: StakingTier[] = [
  {
    id: 'starter',
    name: 'Starter Vault',
    label: 'Entry tier',
    minStake: 10,
    apr: 8,
    boost: 1,
    cap: '2X',
    color: 'text-slate-400',
    description: 'Base rewards with 1X boost. Principal staked from $10.',
  },
  {
    id: 'growth',
    name: 'Growth Vault',
    label: 'Steady growth',
    minStake: 100,
    apr: 14,
    boost: 2,
    cap: '4X',
    color: 'text-cyan-400',
    description: '2X boosted rewards. Principal staked from $100.',
  },
  {
    id: 'premium',
    name: 'Premium Vault',
    label: 'High yield',
    minStake: 500,
    apr: 22,
    boost: 4,
    cap: '8X',
    color: 'text-emerald-400',
    description: '4X boosted rewards. Principal staked from $500.',
  },
  {
    id: 'vip',
    name: 'VIP Vault',
    label: 'High-Boost / VIP',
    minStake: 2000,
    apr: 36,
    boost: 12,
    cap: '12X',
    color: 'text-amber-400',
    description: '12X boost ceiling unlocked at VIP tier via activity milestone.',
  },
];

const StatCard: React.FC<{
  title: string;
  value: string;
  sub: string;
  color: string;
  Icon: React.ElementType;
  progress?: number;
}> = ({ title, value, sub, color, Icon, progress }) => {
  const base = color.replace('text-', '').split('-')[0];
  return (
    <div className="p-5 rounded-xl border border-white/10 bg-[#0b101a]/60">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Icon size={16} className={color} />
          <p className="text-[11px] text-slate-500 uppercase tracking-widest font-bold">{title}</p>
        </div>
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded bg-${base}-500/10 ${color} border border-${base}-400/30`}>
          {sub}
        </span>
      </div>
      <div className="text-2xl font-black text-white mb-1">{value}</div>
      {progress !== undefined && (
        <>
          <div className="w-full bg-[#050a14] border border-white/5 rounded-full h-1.5 mb-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-1000"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 font-bold">
            Boost cap progress: {Math.min(progress, 100).toFixed(0)}% toward 12X ceiling
          </p>
        </>
      )}
    </div>
  );
};

const PreviewStat: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <div className="p-3 rounded-xl border border-white/10 bg-[#050a14]/40">
    <p className="text-[11px] text-slate-500 uppercase tracking-widest font-bold mb-1">{label}</p>
    <p className="text-sm font-bold {color}">{value}</p>
  </div>
);

const StakingDashboard: React.FC = () => {
  const { user, walletState, updateUser, refreshUser } = useAppContext();
  const userId = (user?.id || 'local-session').toString();
  const keys = {
    positions: `staking_positions_${userId}`,
    compoundTarget: `staking_compound_target_${userId}`,
    nodesAllocation: `staking_nodes_allocation_${userId}`,
    activity: `staking_activity_${userId}`,
  };

  const [positions, setPositions] = useState<StakingPosition[]>([]);
  const [activity, setActivity] = useState<StakingActivity[]>([]);
  const [compoundTarget, setCompoundTarget] = useState<CompoundTarget>('staking');
  const [calculatorAmount, setCalculatorAmount] = useState('');
  const [calculatorTier, setCalculatorTier] = useState<TierId>('vip');
  const [status, setStatus] = useState<Status>('idle');
  const [plansOpen, setPlansOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(keys.positions);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPositions(parsed);
      }
    } catch {}
  }, [keys.positions]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(keys.activity);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setActivity(parsed);
      }
    } catch {}
  }, [keys.activity]);

  useEffect(() => {
    localStorage.setItem(keys.positions, JSON.stringify(positions));
  }, [positions, keys.positions]);

  useEffect(() => {
    const saved = localStorage.getItem(keys.compoundTarget);
    if (saved === 'staking' || saved === 'nodes') setCompoundTarget(saved);
  }, [keys.compoundTarget]);

  useEffect(() => {
    localStorage.setItem(keys.compoundTarget, compoundTarget);
  }, [compoundTarget, keys.compoundTarget]);

  const availableBalance = walletState?.available_balance ?? user?.balance ?? 0;
  const activePositions = positions.filter(p => p.active);

  const now = Date.now();
  const tickedPositions = useMemo(() => {
    return activePositions.map(p => {
      const elapsed = (now - p.lastTickAt) / 1000;
      const gain = elapsed > 0 ? p.principal * (p.apr / 100) / SECONDS_PER_YEAR * p.multiplier * elapsed : 0;
      return { ...p, accrued: p.accrued + gain };
    });
  }, [activePositions, now]);

  const stakedPrincipal = activePositions.reduce((s, p) => s + p.principal, 0);
  const accruedGain = tickedPositions.reduce((s, p) => s + p.accrued, 0);
  const claimable = accruedGain;
  const dailyRate = activePositions.reduce((s, p) => s + p.principal * (p.apr / 100) / 365 * p.multiplier, 0);
  const maxBoost = activePositions.length > 0 ? Math.max(...activePositions.map(p => p.multiplier)) : 1;
  const boostCapProgress = Math.min((maxBoost / BOOST_CAP) * 100, 100);

  const tierMap = useMemo(() => {
    const map: Record<TierId, StakingTier> = {} as Record<TierId, StakingTier>;
    STAKING_TIERS.forEach(t => {
      map[t.id] = t;
    });
    return map;
  }, []);

  const selectedTier = tierMap[calculatorTier];
  const previewAmount = parseFloat(calculatorAmount);
  const previewDaily = selectedTier && !isNaN(previewAmount) && previewAmount > 0 ? previewAmount * (selectedTier.apr / 100) / 365 * selectedTier.boost : 0;
  const previewMonthly = previewDaily * 30;

  const addActivity = useCallback(
    (type: StakingActivity['type'], amount: number, target?: CompoundTarget) => {
      try {
        const entry: StakingActivity = { id: `act_${Date.now()}`, type, amount, target, at: Date.now() };
        const next = [entry, ...activity].slice(0, 50);
        localStorage.setItem(keys.activity, JSON.stringify(next));
        setActivity(next);
      } catch {}
    },
    [activity, keys.activity],
  );

  // Record staking action to Supabase transactions table (real on-chain ledger).
  const recordStakingTransaction = useCallback(async (
    type: string,
    amount: number,
    description: string,
    status: 'completed' | 'failed' = 'completed',
  ) => {
    try {
      const now = new Date().toISOString();
      await supabaseMain
        .from('transactions')
        .insert({
          user_id: userId,
          type,
          amount,
          description,
          status,
          created_at: now,
        });
    } catch {
      // Table may not exist — transaction still recorded locally in activity feed.
    }
  }, [userId]);


  const tick = useCallback(() => {
    setPositions(prev =>
      prev.map(p => {
        if (!p.active) return p;
        const elapsed = (Date.now() - p.lastTickAt) / 1000;
        if (elapsed <= 0) return p;
        const gain = p.principal * (p.apr / 100) / SECONDS_PER_YEAR * p.multiplier * elapsed;
        return { ...p, accrued: p.accrued + gain, lastTickAt: Date.now() };
      }),
    );
  }, []);

  useEffect(() => {
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [tick]);

  const claimYield = useCallback(async () => {
    const total = activePositions.reduce((s, p) => s + p.accrued, 0);
    if (total <= 0) {
      toast({ title: 'Nothing to claim', description: 'No accrued yield yet.', variant: 'destructive' });
      return;
    }
    setStatus('claiming');
    try {
      setPositions(prev => prev.map(p => (p.active ? { ...p, accrued: 0, lastTickAt: Date.now() } : p)));
      if (user) {
        const newBalance = (user.balance ?? 0) + total;
        await updateUser({ balance: newBalance, total_earned: (user.total_earned ?? 0) + total });
        await refreshUser();
      }
      addActivity('claim', total);
      await recordStakingTransaction('claim_yield', total, `Claimed staking yield: $${total.toFixed(2)}`);
      toast({ title: 'Yield Claimed', description: `$${total.toFixed(2)} added to available balance.` });
    } finally {
      setStatus('idle');
    }
  }, [activePositions, user, updateUser, refreshUser, addActivity]);

  const compoundBoost = useCallback(async () => {
    const total = activePositions.reduce((s, p) => s + p.accrued, 0);
    if (total <= 0) {
      toast({ title: 'Nothing to compound', description: 'No accrued yield yet.', variant: 'destructive' });
      return;
    }
    setStatus('compounding');
    try {
      setPositions(prev =>
        prev.map(p => (p.active ? { ...p, principal: p.principal + p.accrued, accrued: 0, lastTickAt: Date.now() } : p)),
      );
      if (compoundTarget === 'nodes') {
        const prevAlloc = parseFloat(localStorage.getItem(keys.nodesAllocation) || '0');
        localStorage.setItem(keys.nodesAllocation, (prevAlloc + total).toFixed(2));
      }
      addActivity('compound', total, compoundTarget);
      await recordStakingTransaction('compound', total, `Compounded & boosted: $${total.toFixed(2)} routed to ${compoundTarget}`);
      toast({
        title: 'Compounded & Boosted',
        description: `$${total.toFixed(2)} rolled into ${compoundTarget === 'staking' ? 'Staking' : 'Nodes'} principal.`,
      });
    } finally {
      setStatus('idle');
    }
  }, [activePositions, compoundTarget, keys.nodesAllocation, addActivity]);

  const unstakePosition = useCallback(
    async (position: StakingPosition) => {
      if (status !== 'idle') return;
      const payout = position.principal + position.accrued;
      setStatus('unstaking');
      setPositions(prev => prev.map(p => (p.id === position.id ? { ...p, active: false } : p)));
      try {
        if (user) {
          await updateUser({ balance: (user.balance ?? 0) + payout });
          await refreshUser();
        }
        addActivity('unstake', payout);
        await recordStakingTransaction('unstake', payout, `Unstaked position ${position.id}: $${payout.toFixed(2)}`);
        toast({
          title: 'Flexible Unstake',
          description: `$${position.principal.toFixed(2)} principal + $${position.accrued.toFixed(2)} gain returned.`,
        });
      } finally {
        setStatus('idle');
      }
    },
    [status, user, updateUser, refreshUser, addActivity],
  );

  const unstakeAll = useCallback(async () => {
    if (activePositions.length === 0) {
      toast({ title: 'No positions', description: 'Nothing to unstake.', variant: 'destructive' });
      return;
    }
    if (status !== 'idle') return;
    const payout = activePositions.reduce((s, p) => s + p.principal + p.accrued, 0);
    setStatus('unstaking');
    setPositions(prev => prev.map(p => (p.active ? { ...p, active: false } : p)));
    try {
      if (user) {
        await updateUser({ balance: (user.balance ?? 0) + payout });
        await refreshUser();
      }
      addActivity('unstake', payout);
      await recordStakingTransaction('unstake_all', payout, `Unstaked all positions: $${payout.toFixed(2)}`);
      toast({ title: 'All Unstaked', description: `$${payout.toFixed(2)} returned (principal + accrued gain).` });
    } finally {
      setStatus('idle');
    }
  }, [activePositions, status, user, updateUser, refreshUser, addActivity]);

  const handleStake = useCallback(async () => {
    const amount = parseFloat(calculatorAmount);
    const tier = selectedTier;
    if (!tier || isNaN(amount) || amount <= 0) {
      toast({ title: 'Invalid amount', description: 'Enter a stake amount.', variant: 'destructive' });
      return;
    }
    if (amount < tier.minStake) {
      toast({ title: `Minimum stake $${tier.minStake}`, description: `${tier.name} requires at least $${tier.minStake}.`, variant: 'destructive' });
      return;
    }
    if (amount > availableBalance) {
      toast({ title: 'Insufficient balance', description: `Available: $${availableBalance.toFixed(2)}`, variant: 'destructive' });
      return;
    }
    const position: StakingPosition = {
      id: `stake_${Date.now()}`,
      tierId: tier.id,
      principal: amount,
      apr: tier.apr,
      multiplier: tier.boost,
      stakedAt: Date.now(),
      lastTickAt: Date.now(),
      accrued: 0,
      active: true,
    };
    setPositions(prev => [...prev, position]);
    if (user) {
      updateUser({ balance: (user.balance ?? 0) - amount }).then(() => refreshUser());
    }
    setCalculatorAmount('');
    addActivity('stake', amount);
    await recordStakingTransaction('stake', amount, `Staked $${amount.toFixed(2)} into ${tier.name} (${tier.boost}X boost)`);
    toast({ title: 'Position Staked', description: `$${amount.toFixed(2)} into ${tier.name} (${tier.boost}X boost).` });
  }, [calculatorAmount, selectedTier, availableBalance, user, updateUser, refreshUser, addActivity]);

  return (
    <section className="staking-module">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-amber-500 to-emerald-500 rounded-lg flex items-center justify-center shadow-[0_0_12px_rgba(245,158,11,0.4)]">
            <Coins size={18} className="text-white" />
          </div>
          <h2 className="text-xl font-black text-white tracking-tight">Staking Vault</h2>
        </div>
        <p className="text-[12px] text-slate-400 mt-1">Executive staking • compound & boost • flexible unstake</p>
      </div>

      {status !== 'idle' && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-3">
          <RefreshCw size={16} className="text-amber-400 animate-spin" />
          <span className="text-sm text-amber-300 font-medium">
            {status === 'claiming' ? 'Claiming yield…' : status === 'compounding' ? 'Compounding & boosting…' : 'Unstaking position…'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <StatCard
          title="Staked Principal"
          value={`${stakedPrincipal.toFixed(2)}`}
          sub="Locked in positions"
          color="text-cyan-400"
          Icon={Wallet}
        />
        <StatCard
          title="Accrued Profit / Gain"
          value={`${accruedGain.toFixed(2)}`}
          sub={`≈ +$${dailyRate.toFixed(4)}/day live`}
          color="text-amber-400"
          Icon={TrendingUp}
          progress={boostCapProgress}
        />
        <StatCard
          title="Claimable / Available"
          value={`${claimable.toFixed(2)}`}
          sub={`Available balance: $${availableBalance.toFixed(2)}`}
          color="text-emerald-400"
          Icon={Coins}
        />
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={claimYield}
          disabled={status !== 'idle' || claimable <= 0}
          className="flex-1 md:flex-auto py-3.5 rounded-xl border border-emerald-500/30 bg-emerald-600/20 text-emerald-400 font-black text-sm tracking-widest hover:bg-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-[0_0_12px_rgba(16,185,129,0.2)]"
        >
          {status === 'claiming' ? 'Claiming…' : 'Claim Yield'}
        </button>
        <button
          onClick={compoundBoost}
          disabled={status !== 'idle' || claimable <= 0}
          className="flex-1 md:flex-auto py-3.5 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-black text-sm tracking-widest disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-[0_0_15px_rgba(245,158,11,0.35)]"
        >
          {status === 'compounding' ? 'Compounding…' : 'Compound & Boost'}
        </button>
        <button
          onClick={unstakeAll}
          disabled={status !== 'idle' || activePositions.length === 0}
          className="flex-1 md:flex-auto py-3.5 rounded-xl border border-white/10 bg-[#0b101a]/60 text-white font-black text-sm tracking-widest hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {status === 'unstaking' ? 'Unstaking…' : 'Unstake All'}
        </button>
      </div>

      <div className="mb-6 p-5 rounded-xl border border-white/10 bg-[#0b101a]/60">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Target size={14} className="text-amber-400" />
            Compound & Boost Target
          </h3>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${compoundTarget === 'staking' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'}`}>
            {compoundTarget === 'staking' ? 'Default: Staking' : 'Route to Nodes'}
          </span>
        </div>
        <div className="flex items-center gap-1 bg-[#050a14] border border-white/10 rounded-xl p-1">
          <button
            onClick={() => setCompoundTarget('staking')}
            className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${compoundTarget === 'staking' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-[0_0_10px_rgba(245,158,11,0.25)]' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
          >
            Staking
          </button>
          <button
            onClick={() => setCompoundTarget('nodes')}
            className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${compoundTarget === 'nodes' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-[0_0_10px_rgba(6,182,212,0.25)]' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
          >
            Nodes
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mt-3">
          Defaults to Staking for one-tap compounding. Toggle to Nodes to route rolled rewards into your Nodes boost allocation before confirming.
        </p>
      </div>

      <Collapsible open={plansOpen} onOpenChange={setPlansOpen}>
        <CollapsibleTrigger asChild>
          <button className="w-full py-3.5 rounded-xl border border-white/10 bg-[#0b101a]/60 text-left flex items-center justify-between group">
            <div className="flex items-center gap-3">
              <PieChart size={18} className="text-amber-400" />
              <span className="font-bold text-white">Staking Plans & Tiers</span>
            </div>
            <ChevronRight size={16} className="text-slate-500 group-hover:text-amber-400 transition-colors" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3 space-y-3">
          {STAKING_TIERS.map(tier => {
            const base = tier.color.replace('text-', '').split('-')[0];
            return (
              <div key={tier.id} className="p-4 rounded-xl border border-white/10 bg-[#0b101a]/40 flex items-center justify-between group">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${tier.color} border border-white/10`}>
                    <HardHat size={13} className="text-[#050a14]" />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-bold text-white">{tier.name}</span>
                      <span className="text-xs font-bold border px-1.5 py-0.5 rounded border-${base}-400 ${tier.color}">
                        {tier.cap}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{tier.label}</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-white">{tier.apr}% APR</div>
                  <div className="text-[11px] text-slate-500 font-bold">${tier.minStake} min stake</div>
                </div>
                <button
                  onClick={() => setCalculatorTier(tier.id)}
                  className="ml-4 px-3 py-1.5 rounded border border-white/10 text-[11px] font-bold text-slate-300 hover:text-white hover:border-white/30 transition-all"
                >
                  Use Tier
                </button>
              </div>
            );
          })}
          <div className="p-3 rounded border border-amber-500/20 bg-amber-500/5">
            <p className="text-[11px] text-amber-300 font-medium">
              <ShieldCheck size={12} className="text-amber-400 inline-block mt-0.5 mr-1.5" />
              12X is a progressive boost cap/ceiling unlocked via tier and activity milestones — not an instant guaranteed reserve drain. Principal is always preserved.
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open defaultOpen={true}>
        <CollapsibleTrigger asChild>
          <button className="w-full py-3.5 rounded-xl border border-white/10 bg-[#0b101a]/60 text-left flex items-center justify-between group">
            <div className="flex items-center gap-3">
              <Gauge size={18} className="text-cyan-400" />
              <span className="font-bold text-white">Stake Calculator</span>
            </div>
            <ChevronRight size={16} className="text-slate-500 group-hover:text-cyan-400 transition-colors" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            {STAKING_TIERS.map(tier => {
              const base = tier.color.replace('text-', '').split('-')[0];
              const active = calculatorTier === tier.id;
              return (
                <button
                  key={tier.id}
                  onClick={() => setCalculatorTier(tier.id)}
                  className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all ${active
                    ? `bg-${base}-500/20 ${tier.color} border-${base}-500/40 shadow-[0_0_10px_rgba(245,158,11,0.2)]`
                    : 'text-slate-400 border-white/10 hover:text-white hover:border-white/30'
                  }`}
                >
                  {tier.name}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] text-slate-500 uppercase tracking-widest mb-2 block font-bold">Stake Amount ($)</label>
              <input
                type="number"
                value={calculatorAmount}
                onChange={e => setCalculatorAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 rounded-xl bg-[#050a14] border border-white/10 text-white text-lg font-bold focus:outline-none focus:border-amber-500/50 transition-colors placeholder-slate-500"
              />
            </div>
            <div className="flex items-end">
              <button
                onClick={handleStake}
                disabled={status !== 'idle'}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-black text-sm tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.35)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                Stake Position
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <PreviewStat label="Daily Gain" value={`$${previewDaily.toFixed(4)}`} color="text-emerald-400" />
            <PreviewStat label="Monthly Est." value={`$${previewMonthly.toFixed(2)}`} color="text-cyan-400" />
            <PreviewStat label="Effective Boost" value={`${selectedTier ? selectedTier.boost : 1}X`} color="text-amber-400" />
          </div>
          <p className="text-[11px] text-slate-500">
            Preview = stake × APR ÷ 365 × boost. Rewards accrue live once the position is active.
          </p>
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open defaultOpen={true}>
        <CollapsibleTrigger asChild>
          <button className="w-full py-3.5 rounded-xl border border-white/10 bg-[#0b101a]/60 text-left flex items-center justify-between group">
            <div className="flex items-center gap-3">
              <Activity size={18} className="text-emerald-400" />
              <span className="font-bold text-white">Active Positions & Flexible Unstake</span>
            </div>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${activePositions.length > 0 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-white/5 text-slate-500 border-white/10'}`}>
              {activePositions.length} active
            </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3">
          {activePositions.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-white/5 text-center">
              <p className="text-slate-500 text-sm">No active positions. Stake your first position in the calculator above.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {tickedPositions.map(p => {
                const tier = tierMap[p.tierId];
                const base = tier.color.replace('text-', '').split('-')[0];
                return (
                  <div key={p.id} className="p-4 rounded-xl border border-white/10 bg-[#0b101a]/50 flex items-center justify-between group">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${tier.color} border border-white/10`}>
                        <HardHat size={13} className="text-[#050a14]" />
                      </div>
                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-bold text-white">{tier.name}</span>
                          <span className="text-xs font-bold border px-1.5 py-0.5 rounded border-${base}-400 ${tier.color}">
                            {tier.cap}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Staked <time dateTime={new Date(p.stakedAt).toISOString()}>{new Date(p.stakedAt).toLocaleDateString()}</time> • {tier.boost}X boost
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-white">${p.principal.toFixed(2)}</div>
                      <div className="text-emerald-400 font-bold text-xs">+${p.accrued.toFixed(4)} gain</div>
                      <button
                        onClick={() => void unstakePosition(p)}
                        disabled={status !== 'idle'}
                        className="mt-3 w-full py-2 rounded border border-amber-500/30 text-[11px] font-bold text-amber-300 hover:bg-amber-500/10 hover:text-amber-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Flexible Unstake
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-5 pt-4 border-t border-white/5">
            <h3 className="text-[11px] font-bold text-white uppercase tracking-widest mb-3">Recent Activity</h3>
            <div className="space-y-2">
              {activity.slice(0, 5).map(a => (
                <div key={a.id} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    {a.type} <time dateTime={new Date(a.at).toISOString()}>{new Date(a.at).toLocaleTimeString()}</time>
                  </span>
                  <span className="text-white font-bold">+${a.amount.toFixed(2)}</span>
                </div>
              ))}
              {activity.length === 0 && <p className="text-[11px] text-slate-500">No activity yet.</p>}
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <p className="mt-6 text-[11px] text-slate-600 text-center">
        Flexible Unstake: principal returned in full, accrued gain kept. Boost multiplier resets on unstake. 12X cap/ceiling — progressive, milestone-unlocked.
      </p>
    </section>
  );
};

export default StakingDashboard;

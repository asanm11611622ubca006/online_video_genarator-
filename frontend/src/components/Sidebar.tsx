import { Film, FolderOpen, Home, Info, LogOut } from 'lucide-react';
import type { AuthUser } from '../types/video';

export type NavTab = 'dashboard' | 'videos' | 'about';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOnline: boolean;
  user: AuthUser;
  onLogout: () => void;
}

export function Sidebar({ activeTab, onSelectTab, isOnline, user, onLogout }: SidebarProps) {
  const navItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'dashboard', label: 'Studio', icon: Home },
    { id: 'videos', label: 'Library', icon: FolderOpen },
    { id: 'about', label: 'System', icon: Info },
  ];

  return (
    <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-zinc-800/90 bg-[#101217] p-4 lg:flex">
      <div>
        <div className="mb-7 flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Chandru Studio</h2>
            <p className="text-[11px] text-zinc-500">Video Workspace</p>
          </div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5">
        <div className="rounded-xl border border-zinc-800 bg-[#14161c] p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="truncate font-medium text-zinc-200">{user.name}</span>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              title={isOnline ? 'Connected' : 'Offline'}
            />
          </div>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500">{user.email}</p>
          <button
            onClick={onLogout}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <LogOut className="h-3 w-3" />
            Sign Out
          </button>
        </div>
      </div>
    </aside>
  );
}

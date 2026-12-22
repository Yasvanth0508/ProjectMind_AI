import { Mascot } from './Mascot';
import React, { useState } from 'react';
import { Search, Ellipsis, Plus, ChevronDown, ChevronRight, Folder, PanelLeftClose, PanelLeftOpen, FolderPlus } from 'lucide-react';
import { Project } from '../types';

import type { User } from '@supabase/supabase-js';

interface SidebarProps {
  user: User;
  onLogout: () => void;
  projects: Project[];
  activeProjectId: string | null;
  activeChatId: string | null;
  isOpen: boolean;
  onToggleSidebar: () => void;
  onSelectChat: (projectId: string, chatId?: string) => void;
  onManage: (project: Project, chat?: Project["chats"][number]) => void;
  onNewProjectClick: () => void;
  onAddNewChat: (projectId: string) => void;
}

function ProfileAvatar({ user, compact }: { user: User; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = React.useId();
  const name = String(user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'My account');
  return <div className={`pm-profile ${compact ? 'mt-auto' : ''}`}
    onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
    <button className="avatar" aria-label="Profile details" aria-expanded={open} aria-describedby={open ? id : undefined}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
      {name.slice(0, 1).toUpperCase()}
    </button>
    {open && <div id={id} role="tooltip" className="pm-profile-card">
      <strong>{name}</strong>
      {user.email && <span>{user.email}</span>}
      {user.created_at && <small>Joined {new Date(user.created_at).toLocaleDateString(undefined, {month:'long', year:'numeric'})}</small>}
    </div>}
  </div>;
}

export function Sidebar({
  user, onLogout,
  projects,
  activeProjectId,
  activeChatId,
  isOpen,
  onToggleSidebar,
  onSelectChat,
  onManage,
  onNewProjectClick,
  onAddNewChat
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const results = projects.map(project => {
    if (!query || project.name.toLocaleLowerCase().includes(query)) return project;
    const matches = project.chats.filter(chat => chat.title.toLocaleLowerCase().includes(query));
    return { ...project, chats: matches };
  }).filter(project => project.name.toLocaleLowerCase().includes(query) || project.chats.length);

  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>(() => {
    // Expand first project by default
    return projects.length > 0 ? { [projects[0].id]: true } : {};
  });

  React.useEffect(() => {
    if (activeProjectId) setExpandedProjects(prev => ({ ...prev, [activeProjectId]: true }));
  }, [activeProjectId, activeChatId]);

  const toggleProjectExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedProjects(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  if (!isOpen) {
    return (
      <aside id="side-rail" aria-label="Collapsed sidebar">
        <button onClick={onToggleSidebar} id="expand-sidebar-btn" className="pm-icon-btn" title="Expand Sidebar" aria-label="Expand Sidebar">
          <PanelLeftOpen size={18} />
        </button>
        <Mascot size={32} className="my-1" />
        {activeProjectId && <button className="pm-rail-new" onClick={() => onAddNewChat(activeProjectId)} title="New chat" aria-label="New chat in current project">
          <Plus size={18} />
        </button>}
        <div className="pm-rail-sep" />
        <div className="pm-rail-list">
          {projects.map(proj => (
            <button key={proj.id} aria-label={proj.name} data-tip={proj.name}
              onClick={() => onSelectChat(proj.id, proj.chats[0]?.id)}
              className={`pm-icon-btn pm-tip ${proj.id === activeProjectId ? 'is-active' : ''}`}>
              <Folder size={18} />
            </button>
          ))}
          <button className="pm-icon-btn pm-tip" data-tip="New project" aria-label="New Project" onClick={onNewProjectClick}><FolderPlus size={18} /></button>
        </div>
        <ProfileAvatar user={user} compact />
      </aside>
    );
  }

  return (
    <aside id="side">
      <div className="brand">
        <Mascot size={34} />
        <span>ProjectMind</span>
        <button className="pm-icon-btn ml-auto" id="collapse-sidebar-btn" onClick={onToggleSidebar} title="Collapse Sidebar" aria-label="Collapse Sidebar">
          <PanelLeftClose size={18} />
        </button>
      </div>
      {activeProjectId && <button className="newchat" onClick={() => onAddNewChat(activeProjectId)}><Plus size={18} />New chat</button>}
      <label className="search">
        <Search size={17} />
        <input type="search" placeholder="Search chats" aria-label="Search projects and chats" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className="sect flex justify-between items-center">PROJECTS
        <button id="new-project-sidebar-btn" className="pm-icon-btn pm-icon-sm" onClick={onNewProjectClick} title="New Project" aria-label="New Project"><FolderPlus size={16}/></button>
      </div>
      <div className="pm-list scrollbar-thin">
        {!results.length && <p role="status" className="p-3 text-xs">
          {query ? 'No matches. Try another name.' : 'Your projects will appear here.'}
        </p>}
        {results.map((proj, index) => {
          const isProjectActive = proj.id === activeProjectId;
          const isExpanded = !!query || !!expandedProjects[proj.id];

          return (
            <div key={proj.id} className="pm-entry" style={{animationDelay:`${index*.03}s`}}>
              {/* Project Entry Node */}
              <div className={`item proj ${isProjectActive ? 'is-current' : ''}`}>
                <button hidden={!!query} aria-label={`Toggle chats for ${proj.name}`} aria-expanded={isExpanded}
                  onClick={(e) => toggleProjectExpand(proj.id, e)} className="pm-chevron">
                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                <button className="pm-row-main" onClick={() => onSelectChat(proj.id, proj.chats[0]?.id)} aria-current={isProjectActive || undefined}>
                  <Folder size={16} className="pm-folder" />
                  <span title={proj.description || proj.name} className="truncate">{proj.name}</span>
                </button>
                <div className="pm-actions">
                  <button onClick={(e) => { e.stopPropagation(); onAddNewChat(proj.id); }}
                    title="New chat in this project" aria-label={`New chat in ${proj.name}`} className="pm-icon-btn pm-icon-sm">
                    <Plus size={14} />
                  </button>
                  <button title="Rename or delete project" aria-label={`Manage project ${proj.name}`} className="pm-icon-btn pm-icon-sm"
                    onClick={event => { event.stopPropagation(); onManage(proj); }}>
                    <Ellipsis size={15} />
                  </button>
                </div>
              </div>

              {/* Chat histories list nested beneath */}
              {isExpanded && (
                <div className="pm-children">
                  {proj.chats.map(chat => {
                    const isChatActive = chat.id === activeChatId;
                    return (
                      <div key={chat.id} className={`item sub ${isChatActive ? "active" : ""}`}>
                        <button className="pm-row-main" aria-current={isChatActive || undefined}
                          onClick={() => onSelectChat(proj.id, chat.id)}><span className="truncate">{chat.title}</span></button>
                        <div className="pm-actions">
                          <button title="Rename or delete chat" aria-label={`Manage chat ${chat.title}`} className="pm-icon-btn pm-icon-sm"
                            onClick={event => { event.stopPropagation(); onManage(proj, chat); }}>
                            <Ellipsis size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {proj.chats.length === 0 && (
                    <button
                      onClick={() => onAddNewChat(proj.id)}
                      className="flex items-center gap-1 px-3 py-1.5 text-[11px] text-pm-text-secondary hover:text-pm-text-primary cursor-pointer italic"
                    >
                      <Plus className="size-3" />
                      <span>Start a chat</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <footer className="user">
        <ProfileAvatar user={user} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{String(user.user_metadata?.display_name || user.email?.split('@')[0] || 'My account')}</div>
          <div className="truncate text-xs text-pm-muted">{user.email}</div>
        </div>
        <button className="text-xs text-pm-muted hover:underline" onClick={onLogout}>Sign out</button>
      </footer>
    </aside>
  );
}

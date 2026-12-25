import React from 'react';
import { GROUPS, TABS } from './data.js';

const TABSTRIP_HEIGHT = 44;
const TOOLBAR_HEIGHT = 46;
// From the window's right edge to the middle of the extension's toolbar button (see .toolbar).
const EXTENSION_BUTTON_INSET = 102;
const TAB_WIDTH = 136;
const PINNED_TAB_WIDTH = 44;

export function windowAt(y, width = 864) {
    return { x: 48, y, width, zoom: 1184 / width };
}

// Match the local font used by .chip, including on Linux renderers.
const chipWidths = new Map();
let canvas;
function chipWidth(group) {
    if (!chipWidths.has(group)) {
        canvas ??= document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.font = '700 15px system-ui, sans-serif';
        chipWidths.set(group, Math.ceil(context.measureText(group.title).width) + 26);
    }
    return chipWidths.get(group);
}

/** Tab keys, left to right → tab strip items, with a group's name chip before its first tab. */
function stripItems(keys) {
    return keys.flatMap((key, index) => {
        const { groupId } = TABS[key];
        return groupId !== -1 && TABS[keys[index - 1]]?.groupId !== groupId ? [`group:${groupId}`, key] : [key];
    });
}

function layout(items) {
    const x = {};
    let end = 8;
    for (const item of items) {
        x[item] = end;
        if (item.startsWith('group:')) end += chipWidth(GROUPS[item.slice(6)]);
        else end += TABS[item].pinned ? PINNED_TAB_WIDTH : TAB_WIDTH;
    }
    x.newTab = end + 6;
    return x;
}

/** Places children at (x, y) in the scene, optionally zoomed. */
export function Place({ x, y, zoom = 1, style, children }) {
    return (
        <div style={{ position: 'absolute', left: x, top: y, ...style }}>
            <div style={{ zoom }}>{children}</div>
        </div>
    );
}

/** A browser window whose tabs glide from one order to another as `progress` goes from 0 to 1. */
export function BrowserWindow({ from, to = from, progress = 0, active, page = 'none', width, extensionPressed = false, badge }) {
    const items = stripItems(from);
    const start = layout(items);
    const end = to === from ? start : layout(stripItems(to));
    const lift = Math.sin(Math.PI * progress);
    const url = TABS[active].url.replace(/^https:\/\//, '');
    const slash = url.indexOf('/');
    return (
        <div className="window" style={{ width }}>
            <div className="tabstrip">
                {items.map(item => {
                    const moving = start[item] !== end[item];
                    const grouped = item.startsWith('group:') || TABS[item].groupId !== -1;
                    return (
                        <StripItem
                            key={item}
                            item={item}
                            active={item === active}
                            style={{
                                transform: `translate(${start[item] + (end[item] - start[item]) * progress}px, ${moving ? -3 * lift : 0}px)`,
                                // Keep the chip and its tabs visible as one strip over crossing tabs.
                                zIndex: moving ? (grouped ? 2 : 1) : 0,
                                '--lift': moving ? lift : 0,
                            }}
                        />
                    );
                })}
                <div className="item newtab" style={{ transform: `translateX(${start.newTab + (end.newTab - start.newTab) * progress}px)` }}>+</div>
            </div>
            <div className="toolbar">
                <span className="btn"><BackIcon /></span>
                <span className="btn"><ForwardIcon /></span>
                <span className="btn"><ReloadIcon /></span>
                <div className="omnibox"><b>{url.slice(0, slash)}</b>{url.slice(slash)}</div>
                <span className="btn"><PuzzleIcon /></span>
                <span className={`btn${extensionPressed ? ' pressed' : ''}`}>
                    <Badge size={18} />
                    {badge && (
                        <span className="badge" style={{ background: badge.color, opacity: badge.shown, transform: `scale(${0.6 + 0.4 * badge.shown})` }}>
                            {badge.text}
                        </span>
                    )}
                </span>
                <span className="avatar" />
                <span className="btn"><MoreIcon /></span>
            </div>
            {page === 'short' && (
                <div className="viewport" style={{ height: 64, paddingTop: 20 }}>
                    <div className="line" style={{ width: '58%' }} />
                    <div className="line" style={{ width: '34%' }} />
                </div>
            )}
            {page === 'full' && (
                <div className="viewport">
                    <div className="line title" />
                    {[92, 84, 88, 61].map(width => <div key={width} className="line" style={{ width: `${width}%` }} />)}
                    <div className="cards"><div /><div /><div /></div>
                </div>
            )}
        </div>
    );
}

function StripItem({ item, active, style }) {
    if (item.startsWith('group:')) {
        const group = GROUPS[item.slice(6)];
        return (
            <div className="item group-label" style={{ ...style, width: chipWidth(group), '--group': group.color }}>
                <span className="chip">{group.title}</span>
            </div>
        );
    }
    const tab = TABS[item];
    const group = GROUPS[tab.groupId];
    const className = ['item', 'tab', tab.pinned && 'pinned', active && 'active'].filter(Boolean).join(' ');
    return (
        <div className={className} style={{ ...style, ...(group && { '--group': group.color }) }}>
            <span className="fav" style={{ background: tab.fav[0] }}>{tab.fav[1]}</span>
            {!tab.pinned && <span className="title">{tab.title}</span>}
        </div>
    );
}

// The toolbar icon's right-click menu, as Chrome shows it.
const MENU_ITEMS = [
    { id: 'head', label: 'Neat Tab Sorter', kind: 'head' },
    { kind: 'sep' },
    { id: 'undo', label: 'Undo last sort' },
    { kind: 'sep' }, // Desktop Chrome draws this before the radio group; the extension doesn't register it.
    { id: 'title', label: 'Sort by title', radio: true },
    { id: 'url', label: 'Sort by URL', radio: true },
    { id: 'custom', label: 'Sort by site (custom)', radio: true },
    { id: 'lastAccessed', label: 'Sort by recently used', radio: true },
    { id: 'openedAt', label: 'Sort by date opened', radio: true },
    { kind: 'sep' },
    { id: 'options', label: 'Options', kind: 'muted' },
    { id: 'unpin', label: 'Unpin', kind: 'muted' },
    { id: 'manage', label: 'Manage extension', kind: 'muted' },
];
const MENU_WIDTH = 272;
const MENU_ITEM_HEIGHT = 26;

/** Anchor the menu below the toolbar button and point beside, not over, the Undo label. */
export function toolbarTargets({ x, y, width, zoom }) {
    const button = {
        x: x + zoom * (width - EXTENSION_BUTTON_INSET),
        y: y + zoom * (TABSTRIP_HEIGHT + TOOLBAR_HEIGHT / 2),
    };
    const menu = { x: button.x - zoom * (MENU_WIDTH - 16), y: button.y + zoom * 16 };
    let top = 8;
    for (const item of MENU_ITEMS) {
        if (item.id === 'undo') break;
        top += item.kind === 'sep' ? 13 : MENU_ITEM_HEIGHT;
    }
    const undo = { x: menu.x + zoom * (MENU_WIDTH - 48), y: menu.y + zoom * (top + MENU_ITEM_HEIGHT / 2) };
    return { button, menu, undo };
}

export function ContextMenu({ hover, rememberOpeningTimes = false }) {
    return (
        <div className="menu" style={{ width: MENU_WIDTH }}>
            {MENU_ITEMS.map((item, index) => {
                if (item.kind === 'sep') return <div key={index} className="sep" />;
                const disabled = item.id === 'openedAt' && !rememberOpeningTimes;
                const className = ['mi', item.kind, disabled && 'disabled', hover === item.id && 'hover'].filter(Boolean).join(' ');
                return (
                    <div key={index} className={className} style={{ height: MENU_ITEM_HEIGHT }}>
                        {item.kind === 'head' && <Badge size={16} />}
                        {item.radio && <span className={`radio${item.id === 'title' ? ' on' : ''}`} />}
                        {item.label}
                    </div>
                );
            })}
        </div>
    );
}

/** The extension icon: a teal badge with white bars, or inverted for teal backgrounds. */
export function Badge({ size, inverse = false, shadow = false }) {
    return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ flex: 'none', filter: shadow ? `drop-shadow(0 ${size / 12}px ${size / 6}px rgb(0 0 0 / 28%))` : undefined }}>
            <defs>
                <linearGradient id="badge" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#14b8a6" />
                    <stop offset="1" stopColor="#0f766e" />
                </linearGradient>
            </defs>
            <rect width="16" height="16" rx="3.5" fill={inverse ? '#fff' : 'url(#badge)'} />
            {/* At toolbar size the rounded bar ends would only blur the edges. */}
            {[[4, 4], [7, 7], [10, 10]].map(([y, length]) => (
                <rect key={y} x="3" y={y} width={length} height="2" rx="1" fill={inverse ? '#0f766e' : '#fff'} shapeRendering={size <= 16 ? 'crispEdges' : undefined} />
            ))}
        </svg>
    );
}

export function Brand({ size, wordSize, vertical = false }) {
    return (
        <div className="brand" style={vertical ? { flexDirection: 'column', gap: size * 0.2 } : undefined}>
            <Badge size={size} inverse shadow />
            <div className="wordmark" style={{ fontSize: wordSize, textShadow: '0 2px 12px rgb(0 0 0 / 20%)' }}>Neat Tab Sorter</div>
        </div>
    );
}

export function Cursor({ x, y, opacity = 1 }) {
    return (
        <svg className="cursor" viewBox="0 0 24 24" style={{ left: x, top: y, opacity }}>
            <path d="M5 2.5v17.2l4.6-4.3 3 6.6 3-1.4-3-6.4h6.3z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
    );
}

export function Ripple({ x, y, progress }) {
    if (progress <= 0 || progress >= 1) return null;
    return <div className="ripple" style={{ left: x, top: y, opacity: 1 - progress, transform: `scale(${0.4 + progress * 0.8})` }} />;
}

const icon = path => () => <svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg>;
const BackIcon = icon('M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z');
const ForwardIcon = icon('M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z');
const ReloadIcon = icon('M17.7 6.3A8 8 0 1 0 19.7 14h-2.1a6 6 0 1 1-1.4-6.2L13 11h7V4z');
const PuzzleIcon = icon('M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.7 2.7 0 0 1 0 5.4H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.7 2.7 0 0 1 5.4 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z');
const MoreIcon = () => (
    <svg viewBox="0 0 24 24">{[5, 12, 19].map(cy => <circle key={cy} cx="12" cy={cy} r="2" fill="currentColor" />)}</svg>
);

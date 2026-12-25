// One uninterrupted window. The restored tab strip is also the start of the README loop.
import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrowserWindow, Brand, ContextMenu, Cursor, Place, Ripple, toolbarTargets, windowAt } from './components.jsx';
import { DEMO_MESSY, DEMO_SORT, DEMO_UNDO } from './data.js';

export const DEMO_SECONDS = 14;

const WINDOW = windowAt(144);
const { button, menu, undo } = toolbarTargets(WINDOW);
const REST = { x: 730, y: 490 };
const CLEAR = { x: button.x - 92, y: button.y + 112 };
const CLICK = 2;
const RIGHT_CLICK = 6.6;
const CHOOSE_UNDO = 9;
const SORT = { start: CLICK + 0.1, end: 2.9, from: DEMO_MESSY, plan: DEMO_SORT, color: '#0d9488' };
const RESTORE = { start: CHOOSE_UNDO + 0.2, end: 10, from: DEMO_SORT.order, plan: DEMO_UNDO, color: '#5f6368' };

const CAPTIONS = [
    {
        start: -1, end: SORT.end,
        title: 'One click sorts this window',
        sub: '“Allow local sorting” is on. “Sort by title” is selected.',
    },
    {
        start: SORT.end, end: 5.6,
        title: 'Issue #2 comes before Issue #19',
        sub: 'Mail stays pinned on the left. The Work tabs move together.',
    },
    {
        start: 5.6, end: 9.8,
        title: 'Right-click the toolbar icon',
        sub: 'Choose “Undo last sort” in this window.',
    },
    {
        start: 9.8, end: DEMO_SECONDS + 1,
        title: 'Back to the original order',
        sub: 'Undo is only for this window in the same session.',
    },
];

const POINTER = [
    [0, REST], [0.8, REST], [1.8, button], [2.2, button], [2.8, CLEAR],
    [5.8, CLEAR], [6.4, button], [6.9, button], [7.5, undo], [9.2, undo], [10, REST],
];
const CLICKS = [[CLICK, button], [RIGHT_CLICK, button], [CHOOSE_UNDO, undo]];

const ease = Easing.bezier(0.65, 0, 0.35, 1);
const progress = (t, start, end) => interpolate(t, [start, end], [0, 1], { easing: ease, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
const visibility = (t, start, end, fade) => Math.min(progress(t, start, start + fade), 1 - progress(t, end - fade, end));

function pointerAt(t) {
    for (let i = 1; i < POINTER.length; i++) {
        const [time, to] = POINTER[i];
        if (t > time) continue;
        const [previousTime, from] = POINTER[i - 1];
        const k = progress(t, previousTime, time);
        return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    }
    return REST;
}

export function Demo({ flat }) {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();
    const t = frame / fps;
    const caption = CAPTIONS.find(c => t >= c.start && t < c.end);
    const action = t < RESTORE.start ? SORT : RESTORE;
    const shown = visibility(t, action.end, action.end + 4, 0.1);
    const menuOpacity = visibility(t, RIGHT_CLICK, RESTORE.start, 0.15);
    const pressed = (t >= CLICK - 0.1 && t < SORT.start) || (t >= RIGHT_CLICK - 0.1 && t < RESTORE.start);
    const click = CLICKS.find(([time]) => t >= time && t < time + 0.45);

    return (
        <AbsoluteFill className={`scene${flat ? ' flat' : ''}`}>
            <div className="caption" style={{ opacity: visibility(t, caption.start, caption.end, 0.2) }}>
                <h2>{caption.title}</h2>
                <p>{caption.sub}</p>
            </div>
            <Place {...WINDOW}>
                <BrowserWindow
                    from={action.from}
                    to={action.plan.order}
                    progress={progress(t, action.start, action.end)}
                    active="issue2"
                    page="full"
                    width={WINDOW.width}
                    extensionPressed={pressed}
                    badge={shown > 0 && { text: String(action.plan.movedTabs), color: action.color, shown }}
                />
            </Place>
            <Place x={48} y={650}><Brand size={40} wordSize={24} /></Place>
            {menuOpacity > 0 && (
                <Place {...menu} zoom={WINDOW.zoom} style={{ opacity: menuOpacity }}>
                    <ContextMenu hover={t >= 7.4 ? 'undo' : undefined} />
                </Place>
            )}
            {click && <Ripple {...click[1]} progress={(t - click[0]) / 0.45} />}
            <Cursor {...pointerAt(t)} opacity={visibility(t, 0.3, 10.5, 0.3)} />
        </AbsoluteFill>
    );
}

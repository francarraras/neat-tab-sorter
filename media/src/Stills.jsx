// The extension icon, and the Chrome Web Store screenshots (1280x800) and promo tiles.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Badge, BrowserWindow, Brand, ContextMenu, Cursor, Place, Ripple, toolbarTargets, windowAt } from './components.jsx';
import { DEMO_MESSY, DEMO_SORT, GROUPS_MESSY, GROUPS_SORTED } from './data.js';

// Drawn on a 16-unit grid, so each size lands on whole pixels. The 128px icon keeps 16px of
// transparent padding, as the Chrome Web Store asks.
export const Icon = ({ size, padding }) => (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Badge size={size - 2 * padding} />
    </AbsoluteFill>
);

function Headline({ title, sub }) {
    return (
        <Place x={48} y={42} style={{ width: 1184 }}>
            <h1 className="headline">{title}</h1>
            <p className="sub">{sub}</p>
        </Place>
    );
}

function BeforeAfter({ before, after, active, width, showClick = false }) {
    const first = windowAt(214, width);
    const second = windowAt(486, width);
    const { button } = toolbarTargets(first);
    return (
        <>
            <Place x={48} y={176}><div className="label">Before</div></Place>
            <Place {...first}>
                <BrowserWindow from={before} active={active} page="short" width={first.width} extensionPressed={showClick} />
            </Place>
            {showClick && (
                <>
                    <Ripple {...button} progress={0.35} />
                    <Cursor x={button.x + 5} y={button.y + 6} />
                </>
            )}
            <Place x={48} y={448}><div className="label">After &nbsp;·&nbsp; Sorted by title</div></Place>
            <Place {...second}>
                <BrowserWindow from={after} active={active} page="short" width={second.width} />
            </Place>
        </>
    );
}

const Footnote = ({ children }) => (
    <Place x={48} y={734} style={{ width: 1184 }}><p className="sub" style={{ margin: 0 }}>{children}</p></Place>
);

export const ScreenshotSort = () => (
    <AbsoluteFill className="scene">
        <Headline title="One click sorts this window" sub="Turn on “Allow local sorting” once on this device, then click the toolbar icon." />
        <BeforeAfter before={DEMO_MESSY} after={DEMO_SORT.order} active="issue2" showClick />
        <Footnote>Mail stays pinned by default. The Work tabs move together. Issue #2 comes before Issue #19.</Footnote>
    </AbsoluteFill>
);

export const ScreenshotMenu = () => {
    const window = windowAt(168);
    const { menu, undo } = toolbarTargets(window);
    return (
        <AbsoluteFill className="scene">
            <Headline title="Right-click the toolbar icon to undo" sub="Choose “Undo last sort” in the same window and session." />
            <Place {...window}>
                <BrowserWindow from={DEMO_SORT.order} active="issue2" page="full" width={window.width} extensionPressed />
            </Place>
            <Place {...menu} zoom={window.zoom}><ContextMenu hover="undo" rememberOpeningTimes /></Place>
            <Cursor {...undo} />
            <Place x={48} y={676} style={{ width: 660 }}>
                <p className="sub" style={{ margin: 0 }}>Closing this window, restarting Chrome, or reloading or updating the extension clears Undo.</p>
            </Place>
            <Place x={48} y={746}>
                <p className="sub" style={{ margin: 0, fontSize: 18 }}>“Sort by date opened” is available here because “Remember opening times” is on.</p>
            </Place>
        </AbsoluteFill>
    );
};

export const ScreenshotGroups = () => (
    <AbsoluteFill className="scene">
        <Headline title="Keep Chrome tab groups together" sub="Groups sort by name by default. Number them to put 2 before 10." />
        <BeforeAfter before={GROUPS_MESSY} after={GROUPS_SORTED} active="news" width={976} />
        <Footnote>You can keep your own group order. Split views stay together as other tabs sort around them.</Footnote>
    </AbsoluteFill>
);

export const PromoSmall = () => (
    <AbsoluteFill className="scene" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Brand size={84} wordSize={30} vertical />
    </AbsoluteFill>
);

// GitHub's social preview (Settings > Social preview), shown when the repository link is shared.
export const SocialPreview = () => {
    const window = windowAt(336);
    return (
        <AbsoluteFill className="scene">
            <Place x={64} y={92}>
                <Brand size={104} wordSize={60} />
                <p className="sub" style={{ fontSize: 28, marginTop: 24 }}>Sort this window. Right-click to undo in the same session.</p>
            </Place>
            <Place {...window}>
                <BrowserWindow from={DEMO_SORT.order} active="issue2" page="short" width={window.width} />
            </Place>
        </AbsoluteFill>
    );
};

export const PromoMarquee = () => (
    <AbsoluteFill className="scene">
        <Place x={76} y={170}>
            <Brand size={96} wordSize={52} />
            <p className="sub" style={{ fontSize: 26, marginTop: 26 }}>Sort a window. Keep groups together.</p>
        </Place>
        <Place x={720} y={88} zoom={1.1}>
            <BrowserWindow from={DEMO_SORT.order} active="issue2" page="full" width={864} />
        </Place>
    </AbsoluteFill>
);

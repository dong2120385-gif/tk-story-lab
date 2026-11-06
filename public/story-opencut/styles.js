// Text presets and their renderer, migrated from the approved Story editor feature only.
const replacements = [
    [/画布/g, 'Story'],
    [/キャンバス/g, 'Story'],
    [/캔버스/g, 'Story'],
    [/\bcanvases\b/gi, 'Stories'],
    [/\bcanvas\b/gi, 'Story']
];
const textAttributes = ['aria-label', 'title', 'placeholder', 'alt'];
const textPresetStorageKey = 'story-opencut:text-presets';
const presetBase = {
    fontSize: 18,
    fontFamily: 'Arial',
    color: '#ffffff',
    background: {
        enabled: false,
        color: '#000000',
        cornerRadius: 0,
        paddingX: 30,
        paddingY: 18,
        offsetX: 0,
        offsetY: 0
    },
    textAlign: 'center',
    fontWeight: 'bold',
    fontStyle: 'normal',
    textDecoration: 'none',
    letterSpacing: 0,
    lineHeight: 1.2,
    transform: { scale: 1, position: { x: 0, y: 0 }, rotate: 0 },
    opacity: 1,
    blendMode: 'normal',
    storyStrokeColor: '#000000',
    storyStrokeWidth: 0,
    storyShadowColor: 'transparent',
    storyShadowBlur: 0,
    storyShadowOffsetX: 0,
    storyShadowOffsetY: 0,
    storyGradientColors: null
};
const storyTextPresets = [
    {
        id: 'story-text-style-white-outline',
        name: '经典白字描边',
        content: '经典描边',
        storyStrokeWidth: 1.25,
        storyStrokeColor: '#111111'
    },
    {
        id: 'story-text-style-yellow-outline',
        name: '亮黄粗描边',
        content: '亮黄标题',
        color: '#ffe45c',
        fontSize: 21,
        fontFamily: 'Impact',
        letterSpacing: 0.8,
        storyStrokeWidth: 1.8,
        storyStrokeColor: '#2a1600'
    },
    {
        id: 'story-text-style-red-white',
        name: '红字白描边',
        content: '重点来了',
        color: '#ff3b30',
        fontSize: 20,
        storyStrokeWidth: 1.4,
        storyStrokeColor: '#ffffff',
        storyShadowColor: 'rgba(0,0,0,0.55)',
        storyShadowBlur: 1.5,
        storyShadowOffsetY: 1
    },
    {
        id: 'story-text-style-cyan-neon',
        name: '青色霓虹',
        content: 'NEON 夜色',
        color: '#68fff5',
        fontFamily: 'Verdana',
        letterSpacing: 1.2,
        storyStrokeWidth: 0.8,
        storyStrokeColor: '#003f4a',
        storyShadowColor: '#00f5ff',
        storyShadowBlur: 2.8
    },
    {
        id: 'story-text-style-pink-glow',
        name: '粉色发光',
        content: '浪漫时刻',
        color: '#ff8fd8',
        fontStyle: 'italic',
        storyStrokeWidth: 0.7,
        storyStrokeColor: '#6f174f',
        storyShadowColor: '#ff3ebd',
        storyShadowBlur: 3.2
    },
    {
        id: 'story-text-style-gradient-sunset',
        name: '日落渐变标题',
        content: 'SUNSET',
        fontSize: 22,
        fontFamily: 'Impact',
        letterSpacing: 1.4,
        storyGradientColors: ['#ffe259', '#ff4b8b'],
        storyStrokeWidth: 1,
        storyStrokeColor: '#5b183c'
    },
    {
        id: 'story-text-style-gradient-ice',
        name: '冰蓝渐变标题',
        content: '未来世界',
        fontSize: 20,
        storyGradientColors: ['#e8fcff', '#36c8ff', '#6c63ff'],
        storyStrokeWidth: 1,
        storyStrokeColor: '#102b5a',
        storyShadowColor: 'rgba(48,191,255,0.75)',
        storyShadowBlur: 2
    },
    {
        id: 'story-text-style-subtitle-bar',
        name: '黑底字幕条',
        content: '人物对白字幕',
        fontSize: 15,
        fontWeight: 'normal',
        background: {
            enabled: true,
            color: 'rgba(0,0,0,0.72)',
            cornerRadius: 22,
            paddingX: 42,
            paddingY: 16
        }
    },
    {
        id: 'story-text-style-yellow-label',
        name: '黄色标签',
        content: '重点提示',
        color: '#161616',
        fontSize: 16,
        background: {
            enabled: true,
            color: '#ffd84d',
            cornerRadius: 18,
            paddingX: 34,
            paddingY: 14
        }
    },
    {
        id: 'story-text-style-red-label',
        name: '红色警示标签',
        content: '高能预警',
        fontSize: 17,
        background: {
            enabled: true,
            color: '#e63232',
            cornerRadius: 10,
            paddingX: 34,
            paddingY: 14
        },
        storyShadowColor: 'rgba(0,0,0,0.45)',
        storyShadowBlur: 1.5,
        storyShadowOffsetY: 1
    },
    {
        id: 'story-text-style-cinematic-gold',
        name: '电影金色衬线',
        content: 'THE STORY',
        color: '#e9cb86',
        fontSize: 20,
        fontFamily: 'Georgia',
        letterSpacing: 1.8,
        storyStrokeWidth: 0.45,
        storyStrokeColor: '#3a2b12',
        storyShadowColor: 'rgba(0,0,0,0.8)',
        storyShadowBlur: 2,
        storyShadowOffsetY: 1.2
    },
    {
        id: 'story-text-style-typewriter',
        name: '打字机旁白',
        content: 'Chapter 01',
        color: '#f2e8d5',
        fontSize: 16,
        fontFamily: 'Courier New',
        fontWeight: 'normal',
        letterSpacing: 0.7,
        storyShadowColor: 'rgba(0,0,0,0.7)',
        storyShadowBlur: 1,
        storyShadowOffsetX: 0.7,
        storyShadowOffsetY: 0.7
    }
].map((preset, index) => ({
    ...presetBase,
    ...preset,
    background: { ...presetBase.background, ...(preset.background || {}) },
    transform: {
        ...presetBase.transform,
        ...(preset.transform || {}),
        position: {
            ...presetBase.transform.position,
            ...(preset.transform?.position || {})
        }
    },
    createdAt: 1_800_000_000_000 + index
}));

function storyText(value) {
    return replacements.reduce(
        (result, [pattern, replacement]) => result.replace(pattern, replacement),
        value
    );
}

function localizeNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
        const current = node.nodeValue || '';
        const next = storyText(current);
        if (next !== current) node.nodeValue = next;
        return;
    }
    if (!(node instanceof Element)) return;
    for (const name of textAttributes) {
        const current = node.getAttribute(name);
        if (!current) continue;
        const next = storyText(current);
        if (next !== current) node.setAttribute(name, next);
    }
    for (const child of node.childNodes) localizeNode(child);
}

function installStoryTextPresets() {
    try {
        const stored = JSON.parse(
            localStorage.getItem(textPresetStorageKey) || '[]'
        );
        const userPresets = Array.isArray(stored)
            ? stored.filter(
                  (preset) =>
                      !String(preset?.id || '').startsWith('story-text-style-')
              )
            : [];
        localStorage.setItem(
            textPresetStorageKey,
            JSON.stringify([...storyTextPresets, ...userPresets])
        );
    } catch (error) {
        console.warn('[Story editor] failed to install text presets:', error);
    }
}

function renderTextPresetCovers() {
    for (const preset of storyTextPresets) {
        for (const span of document.querySelectorAll('[title]')) {
            if (span.getAttribute('title') !== preset.content) continue;
            span.style.fontFamily = `${preset.fontFamily}, sans-serif`;
            span.style.fontSize = '17px';
            span.style.fontWeight = preset.fontWeight;
            span.style.fontStyle = preset.fontStyle;
            span.style.letterSpacing = `${
                Math.max(0, preset.letterSpacing) * 0.7
            }px`;
            span.style.color = preset.color;
            span.style.webkitTextStroke = preset.storyStrokeWidth
                ? `${Math.max(0.6, preset.storyStrokeWidth * 0.75)}px ${
                      preset.storyStrokeColor
                  }`
                : '0 transparent';
            span.style.paintOrder = 'stroke fill';
            span.style.textShadow =
                preset.storyShadowColor !== 'transparent'
                    ? `${preset.storyShadowOffsetX || 0}px ${
                          preset.storyShadowOffsetY || 0
                      }px ${Math.max(1, preset.storyShadowBlur || 0) * 1.8}px ${
                          preset.storyShadowColor
                      }`
                    : 'none';
            if (Array.isArray(preset.storyGradientColors)) {
                span.style.color = 'transparent';
                span.style.backgroundImage = `linear-gradient(90deg, ${preset.storyGradientColors.join(
                    ', '
                )})`;
                span.style.backgroundClip = 'text';
                span.style.webkitBackgroundClip = 'text';
            }
            if (preset.background.enabled) {
                span.style.padding = '5px 9px';
                span.style.borderRadius = `${Math.max(
                    3,
                    preset.background.cornerRadius * 0.28
                )}px`;
                span.style.backgroundColor = preset.background.color;
            }
            const cover = span.parentElement;
            if (cover) {
                cover.style.background = preset.background.enabled
                    ? 'linear-gradient(145deg, #303030, #171717)'
                    : 'linear-gradient(145deg, #25313d, #13171d)';
            }
            const presetActions = span
                .closest('.group\\/preset')
                ?.querySelector('.absolute.top-1.right-1');
            if (presetActions) presetActions.style.display = 'none';
        }
    }
}


export function installStoryStyles() {
    installStoryTextPresets();
    let scheduled = false;
    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'characterData' || record.type === 'attributes') localizeNode(record.target);
            else for (const node of record.addedNodes) localizeNode(node);
        }
        if (!scheduled) { scheduled = true; requestAnimationFrame(() => { scheduled = false; renderTextPresetCovers(); }); }
    });
    localizeNode(document.body);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: textAttributes });
}
export function patchStoryTextStyles(source) {
    const renderMarker = 'for(let H=0;H<N;H++){const X=H*k-I.visualCenterOffset;O.fillText(w[H],0,X),Hhe({';
    if (!source.includes(renderMarker) || !source.includes('raw:{...kt,content:u.content') || !source.includes('dragData:{id:`preset-${t.id}`,type:kt.type,name:t.name,content:t.content')) throw new Error('Unsupported Story text style adapter');
                    const renderStyles = Object.fromEntries(
                        storyTextPresets.map((preset) => [
                            preset.id,
                            {
                                storyStrokeColor: preset.storyStrokeColor,
                                storyStrokeWidth: preset.storyStrokeWidth,
                                storyShadowColor: preset.storyShadowColor,
                                storyShadowBlur: preset.storyShadowBlur,
                                storyShadowOffsetX: preset.storyShadowOffsetX,
                                storyShadowOffsetY: preset.storyShadowOffsetY,
                                storyGradientColors: preset.storyGradientColors
                            }
                        ])
                    );
                    if (source.includes('raw:{...kt,content:u.content')) {
                        source = source.replace(
                            'raw:{...kt,content:u.content',
                            'raw:{...kt,name:u.id,content:u.content'
                        );
                    }
                    if (
                        source.includes(
                            'dragData:{id:`preset-${t.id}`,type:kt.type,name:t.name,content:t.content'
                        )
                    ) {
                        source = source.replace(
                            'dragData:{id:`preset-${t.id}`,type:kt.type,name:t.name,content:t.content',
                            'dragData:{id:`preset-${t.id}`,type:kt.type,name:t.id,content:t.content'
                        );
                    }
                    if (source.includes(renderMarker)) {
                        source = source.replace(
                            renderMarker,
                            `const storyPresetStyles=${JSON.stringify(
                                renderStyles
                            )},storyPreset=storyPresetStyles[this.params.name]||{},storyScale=h/Math.max(1,this.params.fontSize||kt.fontSize),storyGradient=storyPreset.storyGradientColors,storyWidth=Math.max(1,...A.map(storyMetric=>storyMetric.width));if(Array.isArray(storyGradient)&&storyGradient.length>1){const storyStart=this.params.textAlign==="left"?0:this.params.textAlign==="right"?-storyWidth:-storyWidth/2,storyFill=O.createLinearGradient(storyStart,0,storyStart+storyWidth,0);storyGradient.forEach((storyColor,storyIndex)=>storyFill.addColorStop(storyIndex/(storyGradient.length-1),storyColor)),O.fillStyle=storyFill}O.lineJoin="round",O.miterLimit=2,O.shadowColor=storyPreset.storyShadowColor||"transparent",O.shadowBlur=(Number(storyPreset.storyShadowBlur)||0)*storyScale,O.shadowOffsetX=(Number(storyPreset.storyShadowOffsetX)||0)*storyScale,O.shadowOffsetY=(Number(storyPreset.storyShadowOffsetY)||0)*storyScale;for(let H=0;H<N;H++){const X=H*k-I.visualCenterOffset;if((Number(storyPreset.storyStrokeWidth)||0)>0){O.strokeStyle=storyPreset.storyStrokeColor||"#000000",O.lineWidth=(Number(storyPreset.storyStrokeWidth)||0)*storyScale,O.strokeText(w[H],0,X)}O.fillText(w[H],0,X),Hhe({`
                        );
                    }

    return source.replace('const R0="opencut:text-presets"','const R0="story-opencut:text-presets"');
}

'use client';
import {useEffect,useRef} from 'react';
import {mountOfficialCanvasAgent,type StoryboardAgentContext} from '@/lib/official-canvas-agent';
export function RunningHubOfficialAgent({context}:{context:StoryboardAgentContext}){const ref=useRef<HTMLDivElement>(null),current=useRef(context);current.current=context;useEffect(()=>{if(!ref.current)return;return mountOfficialCanvasAgent(ref.current,{storageKey:'tk-ru-agent-canvas:'+(context.episodeId||context.title||'local'),getContext:async()=>current.current})},[context.episodeId,context.title]);return <div ref={ref}/>}

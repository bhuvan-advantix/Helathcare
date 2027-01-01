'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface OrbitalFeatureItem {
    title: string;
    description: string;
    icon: React.ReactNode;
}

interface FeaturesOrbital3DProps {
    features: OrbitalFeatureItem[];
}

export default function FeaturesOrbital3D({ features }: FeaturesOrbital3DProps) {
    const count = features.length;
    const stepDeg = 360 / count;

    const ringRef = useRef<HTMLDivElement>(null);
    const angleRef = useRef(0);
    const velocityRef = useRef(0);
    const draggingRef = useRef(false);
    const hoveredRef = useRef(false);
    const lastXRef = useRef(0);
    const tiltRef = useRef({ x: -6, targetX: -6 });
    const [activeIndex, setActiveIndex] = useState(0);
    const [radius, setRadius] = useState(340);

    // Responsive ring radius
    useEffect(() => {
        const updateRadius = () => {
            if (window.innerWidth < 640) setRadius(230);
            else if (window.innerWidth < 1024) setRadius(360);
            else setRadius(490);
        };
        updateRadius();
        window.addEventListener('resize', updateRadius);
        return () => window.removeEventListener('resize', updateRadius);
    }, []);

    // Animation loop: momentum + gentle idle drift + parallax tilt
    useEffect(() => {
        let raf = 0;
        let lastTime = performance.now();

        const tick = (now: number) => {
            const dt = Math.min((now - lastTime) / 1000, 0.05);
            lastTime = now;

            if (!draggingRef.current) {
                if (Math.abs(velocityRef.current) > 0.05) {
                    angleRef.current += velocityRef.current * dt;
                    velocityRef.current *= Math.pow(0.08, dt);
                } else if (!hoveredRef.current) {
                    // Gentle orbital drift when idle
                    angleRef.current -= 8 * dt;
                }
            }

            tiltRef.current.x += (tiltRef.current.targetX - tiltRef.current.x) * Math.min(dt * 6, 1);

            if (ringRef.current) {
                ringRef.current.style.transform = `translateZ(-${radius}px) rotateX(${tiltRef.current.x}deg) rotateY(${angleRef.current}deg)`;
            }

            const normalized = ((-angleRef.current % 360) + 360) % 360;
            const idx = Math.round(normalized / stepDeg) % count;
            setActiveIndex(prev => (prev === idx ? prev : idx));

            raf = requestAnimationFrame(tick);
        };

        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [count, radius, stepDeg]);

    const rotateToIndex = (index: number) => {
        const targetAngle = -index * stepDeg;
        let delta = ((targetAngle - angleRef.current + 540) % 360) - 180;
        angleRef.current += delta;
        velocityRef.current = 0;
        setActiveIndex(index);
    };

    const handlePointerDown = (e: React.PointerEvent) => {
        draggingRef.current = true;
        lastXRef.current = e.clientX;
        velocityRef.current = 0;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const normY = (e.clientY - rect.top) / rect.height - 0.5;
        tiltRef.current.targetX = -6 - normY * 10;

        if (!draggingRef.current) return;
        const dx = e.clientX - lastXRef.current;
        lastXRef.current = e.clientX;
        const degDelta = dx * 0.35;
        angleRef.current += degDelta;
        velocityRef.current = degDelta * 30;
    };

    const handlePointerUp = () => {
        draggingRef.current = false;
    };

    const handleWheel = (e: React.WheelEvent) => {
        if (Math.abs(e.deltaX) > 2 && Math.abs(e.deltaX) >= Math.abs(e.deltaY)) {
            e.preventDefault();
            const degDelta = -e.deltaX * 0.28;
            angleRef.current += degDelta;
            velocityRef.current = degDelta * 18;
        }
    };

    return (
        <div className="relative w-full">
            {/* Soft ambient glow behind the orbital ring */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                <div className="w-[860px] h-[300px] rounded-full bg-teal-300/20 blur-3xl" />
            </div>

            {/* 3D Orbital Stage */}
            <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                onPointerEnter={() => { hoveredRef.current = true; }}
                onPointerLeave={() => {
                    hoveredRef.current = false;
                    draggingRef.current = false;
                    tiltRef.current.targetX = -6;
                }}
                className="relative mx-auto h-[360px] sm:h-[400px] flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing select-none touch-pan-y"
                style={{ perspective: '1200px' }}
            >
                <div
                    ref={ringRef}
                    className="relative w-[260px] sm:w-[320px] lg:w-[350px] h-[270px] sm:h-[285px]"
                    style={{
                        transformStyle: 'preserve-3d',
                        transform: `translateZ(-${radius}px) rotateX(-6deg) rotateY(0deg)`,
                    }}
                >
                    {features.map((feature, idx) => {
                        const isFront = idx === activeIndex;
                        const angle = idx * stepDeg;

                        return (
                            <div
                                key={feature.title}
                                onClick={() => rotateToIndex(idx)}
                                style={{
                                    transform: `rotateY(${angle}deg) translateZ(${radius}px)`,
                                    backfaceVisibility: 'visible',
                                }}
                                className={`absolute inset-0 rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 ${
                                    isFront
                                        ? 'bg-white/95 border border-teal-200 shadow-[0_24px_50px_-14px_rgba(13,148,136,0.28),inset_0_1px_0_rgba(255,255,255,1)]'
                                        : 'bg-white/75 border border-slate-200/80 shadow-[0_14px_30px_-12px_rgba(15,23,42,0.16)]'
                                }`}
                            >
                                <div>
                                    <div
                                        className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-5 transition-all duration-300 shadow-sm ${
                                            isFront
                                                ? 'bg-primary text-white border border-primary'
                                                : 'bg-teal-50 text-primary border border-teal-100'
                                        }`}
                                    >
                                        {feature.icon}
                                    </div>
                                    <h3
                                        className={`text-lg sm:text-xl font-bold mb-2.5 transition-colors ${
                                            isFront ? 'text-primary' : 'text-slate-900'
                                        }`}
                                    >
                                        {feature.title}
                                    </h3>
                                    <p className="text-slate-500 leading-relaxed text-xs sm:text-sm">
                                        {feature.description}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-center gap-4 mt-4">
                <button
                    type="button"
                    onClick={() => rotateToIndex((activeIndex - 1 + count) % count)}
                    aria-label="Previous feature"
                    className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-primary hover:text-primary text-slate-600 shadow-sm flex items-center justify-center transition-colors"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-2">
                    {features.map((f, idx) => (
                        <button
                            key={f.title}
                            type="button"
                            onClick={() => rotateToIndex(idx)}
                            aria-label={`Show ${f.title}`}
                            className={`h-2 rounded-full transition-all duration-300 ${
                                idx === activeIndex ? 'w-7 bg-primary' : 'w-2 bg-slate-300 hover:bg-slate-400'
                            }`}
                        />
                    ))}
                </div>

                <button
                    type="button"
                    onClick={() => rotateToIndex((activeIndex + 1) % count)}
                    aria-label="Next feature"
                    className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-primary hover:text-primary text-slate-600 shadow-sm flex items-center justify-center transition-colors"
                >
                    <ChevronRight className="w-5 h-5" />
                </button>
            </div>

        </div>
    );
}

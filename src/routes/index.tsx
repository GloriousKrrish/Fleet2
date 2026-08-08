import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion, useScroll, useTransform, useSpring, useMotionValue, useInView } from "framer-motion";
import { useEffect, useRef, useState, useCallback } from "react";
import heroTruck from "@/assets/akashata_hero_truck.png";
import fleetWarehouse from "@/assets/akashata_fleet_warehouse.png";
import { submitClientRequest, type ClientRequestInsert } from "@/services/clientRequestService";
import truckVideo from "@/assets/TruckVideo.mp4";
import truckPoster from "@/assets/TruckOGImg.png";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "Akashata Roadways — Premium Last-Mile Logistics & Fleet Services" },
      {
        name: "description",
        content:
          "Akashata Roadways delivers reliable last-mile logistics with Tata Ace, Mahindra Bolero, and LCV fleet services across India.",
      },
      { property: "og:title", content: "Akashata Roadways — Premium Last-Mile Logistics" },
      {
        property: "og:description",
        content: "Reliable logistics, smarter deliveries, faster movement across India.",
      },
    ],
  }),
});

const NAV = [
  { label: "Our Fleet", href: "#fleet" },
  { label: "Services", href: "#services" },
  { label: "Book Now", href: "#booking" },
  { label: "About", href: "#about" },
];

const HIGHLIGHTS = [
  { k: "Years of Experience", v: "8+", d: "Trusted since 2018" },
  { k: "Cities Served", v: "120+", d: "Pan-India last-mile coverage" },
  { k: "Fleet Vehicles", v: "50+", d: "Mini trucks & pickup fleet" },
  { k: "On-Time Delivery", v: "98%", d: "Industry-leading reliability" },
];

const VEHICLES = [
  {
    name: "Tata Ace Gold",
    type: "Mini Truck",
    tagline: "The last-mile pioneer of Indian logistics.",
    payload: "850 kg",
    deckLength: "7.2 feet",
    volumetric: "220 cu. ft",
    power: "20 HP",
    bestSuited: "E-commerce deliveries, FMCG supply, tight city roads.",
    svg: (
      <svg viewBox="0 0 160 100" className="w-full h-auto text-amber-500 fill-none" stroke="currentColor" strokeWidth="2">
        <path d="M20 70 L55 70 L55 30 L35 30 L20 48 Z" />
        <rect x="25" y="38" width="22" height="15" rx="1" />
        <rect x="58" y="30" width="80" height="40" rx="2" />
        <circle cx="45" cy="78" r="10" />
        <circle cx="115" cy="78" r="10" />
        <line x1="20" y1="58" x2="55" y2="58" strokeWidth="1" />
        <line x1="55" y1="70" x2="138" y2="70" strokeWidth="1" />
      </svg>
    )
  },
  {
    name: "Mahindra Bolero Pickup",
    type: "Heavy Pickup",
    tagline: "Unmatched power for semi-urban haulage.",
    payload: "1,500 kg",
    deckLength: "8.2 feet",
    volumetric: "350 cu. ft",
    power: "75 HP",
    bestSuited: "Industrial raw materials, heavy crates, farm-to-city transport.",
    svg: (
      <svg viewBox="0 0 160 100" className="w-full h-auto text-amber-500 fill-none" stroke="currentColor" strokeWidth="2">
        <path d="M15 70 L50 70 L50 35 L30 35 L15 45 Z" />
        <rect x="23" y="42" width="20" height="14" rx="1" />
        <rect x="53" y="38" width="90" height="32" rx="2" />
        <circle cx="40" cy="76" r="12" />
        <circle cx="118" cy="76" r="12" />
        <line x1="15" y1="55" x2="50" y2="55" strokeWidth="1" />
      </svg>
    )
  },
  {
    name: "Ashok Leyland Dost",
    type: "Light Commercial Vehicle",
    tagline: "Maximum volume, optimized fuel economy.",
    payload: "1,250 kg",
    deckLength: "8.2 feet",
    volumetric: "300 cu. ft",
    power: "58 HP",
    bestSuited: "White goods, parcels, grocery distribution, beverage crates.",
    svg: (
      <svg viewBox="0 0 160 100" className="w-full h-auto text-amber-500 fill-none" stroke="currentColor" strokeWidth="2">
        <path d="M18 68 L52 68 L52 28 L32 28 L18 45 Z" />
        <rect x="24" y="36" width="20" height="15" rx="1" />
        <rect x="55" y="28" width="85" height="40" rx="2" />
        <circle cx="42" cy="76" r="11" />
        <circle cx="116" cy="76" r="11" />
        <line x1="18" y1="52" x2="52" y2="52" strokeWidth="1" />
      </svg>
    )
  },
  {
    name: "Tata Yodha",
    type: "4x4 Crew Pickup",
    tagline: "Tough terrain specialist for remote deliveries.",
    payload: "1,700 kg",
    deckLength: "8.5 feet",
    volumetric: "400 cu. ft",
    power: "85 HP",
    bestSuited: "Off-road transport, hilly terrain cargo, construction sites.",
    svg: (
      <svg viewBox="0 0 160 100" className="w-full h-auto text-amber-500 fill-none" stroke="currentColor" strokeWidth="2">
        <path d="M12 68 L50 68 L50 32 L34 32 L12 42 Z" />
        <rect x="22" y="38" width="20" height="14" rx="1" />
        <rect x="53" y="35" width="95" height="33" rx="2" />
        <circle cx="38" cy="76" r="12" />
        <circle cx="118" cy="76" r="12" />
        <line x1="12" y1="50" x2="50" y2="50" strokeWidth="1" />
      </svg>
    )
  }
];

const JOURNEY_STEPS = [
  {
    title: "1. Pickup Request",
    desc: "A client initiates a booking. Akashata's system matches with the nearest mini-truck in seconds.",
    telemetry: "API Handshake: 200 OK | Payload Registered"
  },
  {
    title: "2. Vehicle Dispatch",
    desc: "A branded Tata Ace is assigned. Route, consignee, and billing tokens are synced to the driver console.",
    telemetry: "Tata Ace #108 dispatched from Bengaluru Central Hub"
  },
  {
    title: "3. Driver Assignment",
    desc: "Verified local operator completes biometric verification and logs truck safety checklists.",
    telemetry: "Operator ID: OK-298 | Biometric Match: 100%"
  },
  {
    title: "4. Live Route Tracking",
    desc: "Sensors stream GPS, fuel rate, axle load, and speed onto our billing-grade ledger in real time.",
    telemetry: "Speed: 64 km/h | Fuel: 82% | Temp: Optimal"
  },
  {
    title: "5. Delivery Movement",
    desc: "Last-mile navigation reroutes around city congestion. Dynamic ETA updates are shared with the consignee.",
    telemetry: "ETA: 14 Mins | Remaining Dist: 8.4 km"
  },
  {
    title: "6. Successful Delivery",
    desc: "Consignee signs via terminal. Photo proof of delivery (POD) is uploaded, and the e-Invoice is generated instantly.",
    telemetry: "Status: Delivered | Invoice #INV-84092 Issued"
  }
];

function AkashataLogo({ className = "h-8 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 500 400" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#aa7c11" />
          <stop offset="30%" stopColor="#f3e5ab" />
          <stop offset="50%" stopColor="#d4af37" />
          <stop offset="70%" stopColor="#f3e5ab" />
          <stop offset="100%" stopColor="#aa7c11" />
        </linearGradient>
        <linearGradient id="roadGrad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1e1e1e" />
          <stop offset="50%" stopColor="#2d2d2d" />
          <stop offset="100%" stopColor="#1e1e1e" />
        </linearGradient>
      </defs>
      <path
        d="M250 30 L110 330 L170 330 L250 140 L330 330 L390 330 Z"
        fill="url(#goldGrad)"
      />
      <path
        d="M100 330 C200 230, 300 230, 400 330"
        stroke="url(#goldGrad)"
        strokeWidth="24"
        fill="none"
      />
      <path
        d="M100 330 C200 230, 300 230, 400 330"
        stroke="url(#roadGrad)"
        strokeWidth="18"
        fill="none"
      />
      <path
        d="M100 330 C200 230, 300 230, 400 330"
        stroke="#ffffff"
        strokeWidth="2"
        strokeDasharray="8 12"
        fill="none"
      >
        <animate
          attributeName="stroke-dashoffset"
          values="100;0"
          dur="2s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}

function CinematicGateway({ onComplete }: { onComplete: () => void }) {
  const [isExiting, setIsExiting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Failsafe: if video fails to play/load within 8 seconds, transition directly to the landing page
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let hasLoaded = false;
    const handleLoaded = () => {
      hasLoaded = true;
    };

    video.addEventListener("canplaythrough", handleLoaded);
    video.addEventListener("playing", handleLoaded);

    const failsafe = setTimeout(() => {
      if (!hasLoaded) {
        console.warn("Video failed to play within timeout. Activating failsafe.");
        onComplete();
      }
    }, 8000);

    // If video error occurs, fail safe immediately
    const handleError = () => {
      console.error("Video element error. Activating failsafe.");
      onComplete();
    };
    video.addEventListener("error", handleError);

    return () => {
      video.removeEventListener("canplaythrough", handleLoaded);
      video.removeEventListener("playing", handleLoaded);
      video.removeEventListener("error", handleError);
      clearTimeout(failsafe);
    };
  }, [onComplete]);

  const handleEnter = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 800);
  }, [isExiting, onComplete]);

  return (
    <div
      className="fixed inset-0 z-[100] overflow-hidden select-none"
      style={{ backgroundColor: "#000" }}
    >
      {/* ═══════════════════════════════════════════════
          LAYER 1 — PRIMARY VIDEO (dominant visual asset)
          Natively uses poster to display instantly during loading,
          avoiding double rendering/flashing of standalone image divs.
          Slow cinematic Ken Burns zoom + subtle drift
          ═══════════════════════════════════════════════ */}
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        poster={truckPoster}
        className="absolute inset-0 w-[100vw] h-[100vh] object-cover"
        style={{
          zIndex: 1,
          transform: "translateZ(0)",
          animation: "gwKenBurns 28s ease-in-out infinite alternate",
          opacity: 1,
          filter: "saturate(1.15) contrast(1.08) brightness(1.04)",
        }}
      >
        <source src={truckVideo} type="video/mp4" />
      </video>

      {/* ═══════════════════════════════════════════════
          LAYER 2 — CINEMATIC POST-PROCESSING OVERLAYS
          ═══════════════════════════════════════════════ */}

      {/* 2a — Deep cinematic vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 2,
          background:
            "radial-gradient(ellipse 80% 70% at 50% 50%, transparent 0%, rgba(0,0,0,0.3) 40%, rgba(0,0,0,0.72) 70%, rgba(0,0,0,0.92) 100%)",
        }}
      />

      {/* 2b — Warm amber color-grade overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 3,
          background:
            "linear-gradient(175deg, rgba(212,175,55,0.08) 0%, rgba(170,124,17,0.05) 20%, transparent 45%, rgba(170,124,17,0.04) 70%, rgba(212,175,55,0.06) 85%, rgba(0,0,0,0.5) 100%)",
          mixBlendMode: "overlay",
        }}
      />

      {/* 2c — Soft bloom / atmospheric glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 4,
          background:
            "radial-gradient(ellipse 60% 50% at 50% 40%, rgba(212,175,55,0.05) 0%, transparent 60%)",
          animation: "gwBloomPulse 6s ease-in-out infinite alternate",
        }}
      />

      {/* 2d — Dark contrast base with depth */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 5,
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.08) 40%, rgba(0,0,0,0.15) 60%, rgba(0,0,0,0.45) 100%)",
        }}
      />

      {/* 2e — Animated light sweep (cinematic lens flare) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 6,
          background:
            "linear-gradient(105deg, transparent 40%, rgba(255,248,220,0.04) 45%, rgba(212,175,55,0.06) 50%, rgba(255,248,220,0.04) 55%, transparent 60%)",
          backgroundSize: "200% 100%",
          animation: "gwLightSweep 8s ease-in-out infinite",
        }}
      />

      {/* 2f — Subtle film grain texture */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 7,
          opacity: 0.018,
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.08) 2px, rgba(255,255,255,0.08) 4px)",
          animation: "gwGrainShift 0.5s steps(4) infinite",
        }}
      />

      {/* 2g — Bottom gradient horizon fade */}
      <div
        className="absolute bottom-0 left-0 right-0 pointer-events-none"
        style={{
          zIndex: 8,
          height: "35vh",
          background:
            "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)",
        }}
      />

      {/* 2h — Top gradient for depth */}
      <div
        className="absolute top-0 left-0 right-0 pointer-events-none"
        style={{
          zIndex: 8,
          height: "20vh",
          background:
            "linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 100%)",
        }}
      />

      {/* ═══════════════════════════════════════════════
          EXIT TRANSITION — White flash + depth blur overlay
          ═══════════════════════════════════════════════ */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 50,
          backgroundColor: "rgba(255,255,255,0.08)",
          opacity: isExiting ? 1 : 0,
          transition: "opacity 600ms cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      />

      {/* ═══════════════════════════════════════════════
          LAYER 3 — FOREGROUND GATEWAY CONTENT
          ═══════════════════════════════════════════════ */}
      <div
        className="relative flex flex-col items-center justify-center h-screen w-screen"
        style={{
          zIndex: 20,
          willChange: isExiting ? "opacity, transform, filter" : "auto",
          opacity: isExiting ? 0 : 1,
          transform: isExiting ? "scale(1.08)" : "scale(1)",
          filter: isExiting ? "blur(12px)" : "blur(0px)",
          transition: isExiting
            ? "opacity 800ms cubic-bezier(0.4, 0, 0.2, 1), transform 800ms cubic-bezier(0.4, 0, 0.2, 1), filter 800ms cubic-bezier(0.4, 0, 0.2, 1)"
            : "none",
        }}
      >
        {/* Interactive Logo Button */}
        <button
          onClick={handleEnter}
          id="gateway-enter-btn"
          aria-label="Enter Fleet Command Center"
          className="group bg-transparent border-none outline-none p-8 rounded-2xl transition-transform duration-300 ease-out hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-amber-500/50 focus-visible:ring-offset-4 focus-visible:ring-offset-black"
          style={{ cursor: "pointer" }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.78, y: 24 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center"
          >
            {/* Multi-ring ambient glow behind logo */}
            <div className="relative">
              {/* Outer atmospheric ring */}
              <div
                className="absolute -inset-16 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(212,175,55,0.06) 0%, rgba(212,175,55,0.02) 40%, transparent 65%)",
                  animation: "gwOuterRing 5s ease-in-out infinite alternate",
                }}
              />
              {/* Inner pulsing glow */}
              <div
                className="absolute -inset-8 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(212,175,55,0.12) 0%, rgba(212,175,55,0.04) 40%, transparent 65%)",
                  animation: "gatewayPulse 3.5s ease-in-out infinite",
                }}
              />
              {/* Existing animated logo — COMPLETELY UNTOUCHED */}
              <AkashataLogo className="h-32 w-auto filter drop-shadow-[0_0_50px_rgba(212,175,55,0.55)] relative" />
            </div>

            <h1 className="font-sans text-4xl md:text-5xl tracking-[0.3em] text-white font-semibold mt-6 text-center drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
              AKASHATA
            </h1>
            <p className="font-sans text-xs md:text-sm tracking-[0.55em] text-amber-500/80 mt-1 font-medium text-center drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
              ROADWAYS
            </p>
          </motion.div>
        </button>

        {/* Enter Prompt */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 0.7, y: 0 }}
          transition={{ duration: 0.9, delay: 0.5, ease: "easeOut" }}
          className="mt-12 flex flex-col items-center gap-3"
        >
          <div className="h-px w-16 bg-gradient-to-r from-transparent via-amber-500/40 to-transparent" />
          <span className="text-[10px] tracking-[0.4em] text-white/40 uppercase font-mono">
            Click to Enter
          </span>
          <motion.svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="text-amber-500/35"
            animate={{ y: [0, 5, 0] }}
            transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
          >
            <path
              d="M4 6L8 10L12 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </motion.svg>
        </motion.div>
      </div>

      {/* ═══════════════════════════════════════════════
          SCOPED KEYFRAMES — Isolated to gateway only
          ═══════════════════════════════════════════════ */}
      <style>{`
        @keyframes gatewayPulse {
          0%, 100% { transform: scale(1); opacity: 0.5; }
          50% { transform: scale(1.35); opacity: 1; }
        }
        @keyframes gwOuterRing {
          0% { transform: scale(1); opacity: 0.4; }
          100% { transform: scale(1.15); opacity: 0.8; }
        }
        @keyframes gwKenBurns {
          0% { transform: scale(1) translate(0, 0) translateZ(0); }
          100% { transform: scale(1.08) translate(-0.8%, -0.5%) translateZ(0); }
        }
        @keyframes gwBloomPulse {
          0% { opacity: 0.4; transform: scale(1); }
          100% { opacity: 1; transform: scale(1.05); }
        }
        @keyframes gwLightSweep {
          0% { background-position: -100% 0; }
          50% { background-position: 200% 0; }
          100% { background-position: -100% 0; }
        }
        @keyframes gwGrainShift {
          0% { transform: translate(0, 0); }
          25% { transform: translate(-1px, 1px); }
          50% { transform: translate(1px, -1px); }
          75% { transform: translate(-1px, -1px); }
          100% { transform: translate(0, 0); }
        }
      `}</style>
    </div>
  );
}

function Counter({ value, duration = 2.5 }: { value: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const numericValue = parseFloat(value.replace(/,/g, "")) || 0;
  const isFloat = value.includes(".");
  const suffix = value.replace(/[0-9.,]/g, "");
  const prefix = value.startsWith("₹") ? "₹" : "";
  const cleanVal = numericValue;

  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, { stiffness: 45, damping: 14 });
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  useEffect(() => {
    if (isInView) {
      motionValue.set(cleanVal);
    }
  }, [isInView, cleanVal, motionValue]);

  useEffect(() => {
    return springValue.on("change", (latest) => {
      if (ref.current) {
        let formatted: string | number = latest;
        if (isFloat) {
          formatted = latest.toFixed(2);
        } else {
          formatted = Math.floor(latest);
        }
        const formattedStr = formatted.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        ref.current.textContent = `${prefix}${formattedStr}${suffix}`;
      }
    });
  }, [springValue, isFloat, prefix, suffix]);

  return <span ref={ref} className="tabular-nums">0</span>;
}

function CustomCursor() {
  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);
  const [isMobile, setIsMobile] = useState(true);

  const transformedX = useTransform(cursorX, (val) => val - 10);
  const transformedY = useTransform(cursorY, (val) => val - 10);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    handleResize();
    window.addEventListener("resize", handleResize);

    const moveCursor = (e: MouseEvent) => {
      cursorX.set(e.clientX - 6);
      cursorY.set(e.clientY - 6);
    };

    window.addEventListener("mousemove", moveCursor);
    return () => {
      window.removeEventListener("mousemove", moveCursor);
      window.removeEventListener("resize", handleResize);
    };
  }, [cursorX, cursorY]);

  if (isMobile) return null;

  return (
    <>
      <motion.div
        className="pointer-events-none fixed top-0 left-0 z-[99] h-3 w-3 rounded-full bg-amber-500 mix-blend-difference"
        style={{ x: cursorX, y: cursorY }}
      />
      <motion.div
        className="pointer-events-none fixed top-0 left-0 z-[99] h-8 w-8 rounded-full border border-amber-500/50"
        style={{
          x: transformedX,
          y: transformedY,
        }}
        transition={{ type: "spring", stiffness: 180, damping: 20 }}
      />
    </>
  );
}

function TiltCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateX = useTransform(y, [-150, 150], [10, -10]);
  const rotateY = useTransform(x, [-150, 150], [-10, 10]);

  function handleMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = event.clientX - rect.left - width / 2;
    const mouseY = event.clientY - rect.top - height / 2;
    x.set(mouseX);
    y.set(mouseY);
  }

  function handleMouseLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
      className={`relative ${className}`}
      whileHover={{ scale: 1.01 }}
      transition={{ type: "spring", stiffness: 200, damping: 18 }}
    >
      {children}
    </motion.div>
  );
}

function Navbar() {
  return (
    <motion.nav
      initial={{ y: -30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className="fixed top-4 left-1/2 z-50 w-[min(1200px,calc(100%-2rem))] -translate-x-1/2"
    >
      <div className="liquid-glass flex items-center justify-between px-5 py-3 border border-white/5">
        <Link to="/" className="flex items-center gap-3">
          <AkashataLogo className="h-8 w-auto filter drop-shadow-[0_0_8px_rgba(212,175,55,0.3)]" />
          <div className="flex flex-col">
            <span className="font-sans text-sm tracking-[0.2em] font-semibold text-white">AKASHATA</span>
            <span className="font-sans text-[8px] tracking-[0.35em] text-amber-500 -mt-1">ROADWAYS</span>
          </div>
        </Link>
        <ul className="hidden gap-8 md:flex">
          {NAV.map((n) => (
            <li key={n.href}>
              <a
                href={n.href}
                className="text-xs uppercase tracking-widest text-white/60 transition hover:text-white font-medium"
              >
                {n.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Link
            to="/auth"
            className="hidden text-xs uppercase tracking-wider text-white/70 transition hover:text-white sm:block px-3"
          >
            Client Sign in
          </Link>
          <Link
            to="/dashboard"
            className="liquid-glass-strong rounded-md px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-400 hover:text-white border border-amber-500/20 hover:border-amber-500/60 transition-all duration-300"
          >
            Launch Cockpit
          </Link>
        </div>
      </div>
    </motion.nav>
  );
}

function Hero() {
  return (
    <section className="relative min-h-screen w-full overflow-hidden pt-36 pb-20 flex flex-col justify-between">
      {/* Background Graphic & Branded Truck Image */}
      <div className="absolute inset-0 z-0">
        <img
          src={heroTruck}
          alt="Akashata Roadways branded fleet at sunset"
          className="absolute inset-0 h-full w-full object-cover opacity-35 filter brightness-[0.45] saturate-[0.85]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/85 to-black" />
        {/* Telemetry overlay grid */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(245,158,11,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(245,158,11,0.03)_1px,transparent_1px)] bg-[size:60px_60px] opacity-30" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-6 w-full mt-auto mb-auto">
        <div className="grid gap-12 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 border border-amber-500/20 rounded-full mb-6"
            >
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-[10px] font-mono tracking-widest text-amber-400 uppercase font-semibold">
                Smart Last-Mile Operations
              </span>
            </motion.div>
            
            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
              className="text-[clamp(44px,7vw,110px)] font-bold tracking-tight leading-[0.9] text-white"
            >
              AKASHATA
              <br />
              <span className="bg-gradient-to-r from-amber-500 via-amber-200 to-amber-600 bg-clip-text text-transparent filter drop-shadow-[0_2px_10px_rgba(245,158,11,0.15)]">
                ROADWAYS
              </span>
            </motion.h1>

            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.2 }}
              className="mt-6 text-xl md:text-2xl font-light tracking-wide text-neutral-300 max-w-lg border-l-2 border-amber-500 pl-4"
            >
              Reliable Logistics. Smarter Deliveries. Faster Movement.
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.3 }}
              className="mt-6 max-w-md text-sm leading-relaxed text-neutral-400 font-light"
            >
              Akashata Roadways provides dependable last-mile transportation services with a modern fleet of mini trucks and pickup vehicles across India.
            </motion.p>
            
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.4 }}
              className="mt-8 flex flex-wrap gap-4"
            >
              <a
                href="#booking"
                className="liquid-glass-strong px-6 py-3 text-xs uppercase tracking-widest font-semibold text-amber-400 border border-amber-500/20 hover:border-amber-500/60 rounded transition-all duration-300"
              >
                Request a Vehicle
              </a>
              <Link
                to="/auth"
                className="liquid-glass px-6 py-3 text-xs uppercase tracking-widest text-neutral-300 hover:text-white border border-white/5 hover:border-white/20 rounded transition-all duration-300"
              >
                Client Sign In →
              </Link>
            </motion.div>
          </div>

          <div className="lg:col-span-5 hidden lg:block">
            {/* Why Choose Us */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: 0.5 }}
              className="liquid-glass-strong border border-neutral-800 p-6 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 h-24 w-24 bg-amber-500/5 rounded-full filter blur-xl" />
              <div className="flex items-center justify-between border-b border-neutral-800/60 pb-3 mb-4">
                <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest">WHY AKASHATA ROADWAYS</span>
              </div>
              
              <div className="space-y-4 text-xs">
                {[
                  { icon: "🛡️", title: "Safety First", desc: "Every vehicle undergoes routine safety inspections and driver verification." },
                  { icon: "⏱️", title: "On-Time Guarantee", desc: "98% on-time delivery rate across all our logistics operations." },
                  { icon: "📍", title: "Pan-India Coverage", desc: "Operating across 120+ cities with last-mile and inter-city routes." },
                  { icon: "💼", title: "Enterprise Ready", desc: "GST-compliant invoicing, dedicated account management, and SLA support." },
                ].map((item) => (
                  <div key={item.title} className="bg-black/30 border border-neutral-900/60 p-3 rounded flex items-start gap-3">
                    <span className="text-lg">{item.icon}</span>
                    <div>
                      <div className="text-white font-semibold">{item.title}</div>
                      <div className="text-neutral-400 mt-0.5 text-[11px] leading-relaxed">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Company Highlights */}
      <div id="about" className="relative z-10 mx-auto max-w-6xl px-6 w-full mt-auto">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {HIGHLIGHTS.map((m, i) => (
            <motion.div
              key={m.k}
              initial={{ opacity: 0, y: 25 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
              className="liquid-glass p-5 border border-white/5 hover:border-amber-500/20 transition-all duration-300"
            >
              <div className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 font-semibold">{m.k}</div>
              <div className="font-serif-i mt-3 text-4xl text-white">{m.v}</div>
              <div className="mt-2 text-[10px] text-neutral-500">{m.d}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FleetHub() {
  const [selectedIdx, setSelectedIdx] = useState(0);

  return (
    <section id="fleet" className="relative mx-auto mt-36 max-w-6xl px-6">
      <div className="text-center mb-16">
        <span className="text-xs uppercase tracking-[0.25em] text-amber-500 font-semibold">The Last-Mile Heroes</span>
        <h2 className="mt-4 text-[clamp(32px,5vw,64px)] font-bold tracking-tight">
          Akashata Branded Fleet
        </h2>
        <p className="mt-4 text-neutral-400 max-w-xl mx-auto text-sm">
          We operate Indian-condition specific small commercial trucks, pick-up trucks, and LCVs to ensure fast movement, tight city transit, and heavy payloads.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Selector Tabs */}
        <div className="lg:col-span-4 space-y-2">
          {VEHICLES.map((v, idx) => (
            <button
              key={v.name}
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left p-4 rounded-lg border transition-all duration-300 flex items-center justify-between ${
                selectedIdx === idx
                  ? "bg-amber-500/10 border-amber-500 text-white"
                  : "bg-neutral-950/20 border-neutral-900 text-neutral-400 hover:border-neutral-800 hover:text-white"
              }`}
            >
              <div>
                <div className="text-xs font-mono text-amber-500/80 mb-0.5">{v.type}</div>
                <div className="font-semibold text-sm">{v.name}</div>
              </div>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={`transition-transform duration-300 ${selectedIdx === idx ? "translate-x-1" : ""}`}
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>

        {/* Selected Fleet Display */}
        <div className="lg:col-span-8">
          <TiltCard className="liquid-glass-strong border border-neutral-800 p-8 min-h-[380px] flex flex-col justify-between">
            <div className="grid gap-8 md:grid-cols-2">
              <div>
                <span className="text-[10px] font-mono tracking-widest text-amber-500 uppercase font-semibold">
                  {VEHICLES[selectedIdx].type} Specifications
                </span>
                <h3 className="text-3xl font-bold mt-2 text-white">{VEHICLES[selectedIdx].name}</h3>
                <p className="mt-3 text-neutral-400 text-xs leading-relaxed italic">
                  "{VEHICLES[selectedIdx].tagline}"
                </p>

                <div className="mt-6 space-y-3">
                  <div className="flex justify-between border-b border-neutral-900 pb-1 text-xs">
                    <span className="text-neutral-500">PAYLOAD CAPACITY:</span>
                    <span className="text-white font-semibold">{VEHICLES[selectedIdx].payload}</span>
                  </div>
                  <div className="flex justify-between border-b border-neutral-900 pb-1 text-xs">
                    <span className="text-neutral-500">DECK LENGTH:</span>
                    <span className="text-white font-semibold">{VEHICLES[selectedIdx].deckLength}</span>
                  </div>
                  <div className="flex justify-between border-b border-neutral-900 pb-1 text-xs">
                    <span className="text-neutral-500">VOLUMETRIC SIZE:</span>
                    <span className="text-white font-semibold">{VEHICLES[selectedIdx].volumetric}</span>
                  </div>
                  <div className="flex justify-between border-b border-neutral-900 pb-1 text-xs">
                    <span className="text-neutral-500">ENGINE POWER:</span>
                    <span className="text-white font-semibold">{VEHICLES[selectedIdx].power}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center bg-black/30 border border-neutral-900 rounded p-4 relative overflow-hidden group min-h-[200px]">
                {/* Glowing vehicle silhouette outline */}
                <div className="w-full max-w-[200px] filter drop-shadow-[0_0_10px_rgba(245,158,11,0.25)] transition-all duration-500 group-hover:scale-105">
                  {VEHICLES[selectedIdx].svg}
                </div>
                <div className="absolute inset-x-0 bottom-3 text-center">
                  <span className="text-[9px] font-mono text-neutral-500 tracking-wider">VEHICLE GRID FRAMEWORK</span>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-neutral-900 pt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="text-xs text-neutral-400 max-w-md">
                <span className="text-amber-500 font-semibold">BEST SUITED FOR: </span>
                {VEHICLES[selectedIdx].bestSuited}
              </div>
              <a
                href="#booking"
                className="liquid-glass px-5 py-2 text-xs uppercase tracking-widest text-white border border-neutral-800 hover:border-amber-500/50 rounded transition-all duration-300 whitespace-nowrap"
              >
                Request dispatch
              </a>
            </div>
          </TiltCard>
        </div>
      </div>
    </section>
  );
}

function Services() {
  const services = [
    { icon: "🚛", title: "Last-Mile Delivery", desc: "Swift doorstep delivery using mini trucks and pickup vehicles for e-commerce, FMCG, and retail supply chains." },
    { icon: "📦", title: "Inter-City Freight", desc: "Reliable cargo movement between cities using our LCV fleet with real-time tracking and insured transit." },
    { icon: "🏭", title: "Industrial Transport", desc: "Heavy-duty pickup transport for construction materials, industrial goods, and raw materials across regions." },
    { icon: "🌾", title: "Agri-Logistics", desc: "Farm-to-market transport with temperature-aware handling for perishable goods and agricultural produce." },
    { icon: "📋", title: "Contract Logistics", desc: "Dedicated fleet arrangements with monthly SLA contracts, fixed routes, and guaranteed vehicle availability." },
    { icon: "⚡", title: "Express & Urgent", desc: "Same-day and next-day express delivery services for time-critical shipments and emergency logistics." },
  ];

  return (
    <section id="services" className="relative mx-auto mt-36 max-w-6xl px-6">
      <div className="text-center mb-16">
        <span className="text-xs uppercase tracking-[0.25em] text-amber-500 font-semibold">What We Offer</span>
        <h2 className="mt-4 text-[clamp(32px,5vw,64px)] font-bold tracking-tight">
          Our Logistics Services
        </h2>
        <p className="mt-4 text-neutral-400 max-w-xl mx-auto text-sm">
          From last-mile e-commerce deliveries to inter-city industrial haulage, Akashata Roadways provides end-to-end fleet services tailored to your business needs.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {services.map((s, i) => (
          <motion.div
            key={s.title}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5, delay: i * 0.06 }}
            className="liquid-glass-strong p-6 border border-neutral-800 hover:border-amber-500/30 transition-colors group"
          >
            <span className="text-2xl">{s.icon}</span>
            <h3 className="text-lg font-semibold mt-3 text-white group-hover:text-amber-400 transition-colors">{s.title}</h3>
            <p className="mt-2 text-xs text-neutral-400 leading-relaxed">{s.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

interface BookingFieldProps {
  label: string;
  field: keyof ClientRequestInsert;
  type?: string;
  required?: boolean;
  placeholder?: string;
  half?: boolean;
  form: ClientRequestInsert;
  set: (field: keyof ClientRequestInsert, value: string) => void;
  errors: Record<string, string>;
}

const BookingField = ({
  label,
  field,
  type = "text",
  required = false,
  placeholder = "",
  half = false,
  form,
  set,
  errors,
}: BookingFieldProps) => (
  <div className={half ? "md:col-span-1" : "md:col-span-2"}>
    <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">
      {label} {required && <span className="text-amber-500">*</span>}
    </label>
    <input
      type={type}
      value={(form[field] as string) || ""}
      onChange={(e) => set(field, e.target.value)}
      placeholder={placeholder}
      className="w-full liquid-glass rounded px-4 py-3 text-sm placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5"
    />
    {errors[field] && <p className="text-[10px] text-red-400 mt-1">{errors[field]}</p>}
  </div>
);

function BookingForm() {
  const VEHICLE_TYPES = [
    "Tata Ace Gold", "Tata Intra", "Tata Yodha", "Ashok Leyland Dost",
    "Mahindra Jeeto", "Mahindra Supro", "Mahindra Bolero Pickup", "Other LCV"
  ];
  const URGENCY_LEVELS = ["Normal", "High", "Urgent"];

  const emptyForm: ClientRequestInsert = {
    company_name: "", contact_person: "", email: "", phone: "", alternate_phone: "",
    business_type: "", gst_number: "", pan_number: "", pickup_location: "",
    drop_location: "", vehicle_type: VEHICLE_TYPES[0], goods_type: "",
    weight_estimate: "", required_date: null, urgency: "Normal",
    special_requirements: "", notes: "",
  };

  const [form, setForm] = useState<ClientRequestInsert>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const set = (field: keyof ClientRequestInsert, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.company_name.trim()) e.company_name = "Required";
    if (!form.contact_person.trim()) e.contact_person = "Required";
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) e.email = "Valid email required";
    if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 10) e.phone = "Valid 10-digit phone required";
    if (!form.pickup_location.trim()) e.pickup_location = "Required";
    if (!form.drop_location.trim()) e.drop_location = "Required";
    if (!form.vehicle_type.trim()) e.vehicle_type = "Required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setSubmitError(null);
    const result = await submitClientRequest(form);
    setSubmitting(false);
    if (result.success) {
      setSubmitted(true);
      setForm(emptyForm);
    } else {
      setSubmitError(result.error || "Failed to submit. Please try again.");
    }
  };

  if (submitted) {
    return (
      <section id="booking" className="relative mx-auto mt-36 max-w-3xl px-6 pb-20">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="liquid-glass-strong border border-emerald-500/20 p-10 text-center"
        >
          <div className="text-4xl mb-4">✅</div>
          <h2 className="text-2xl font-bold text-white">Request Submitted Successfully</h2>
          <p className="mt-3 text-sm text-neutral-400 max-w-md mx-auto">
            Thank you for choosing Akashata Roadways. Our team will review your request and contact you within 24 hours.
          </p>
          <button
            onClick={() => setSubmitted(false)}
            className="liquid-glass mt-6 px-6 py-3 text-xs uppercase tracking-widest text-amber-400 border border-amber-500/20 hover:border-amber-500/60 rounded transition-all"
          >
            Submit Another Request
          </button>
        </motion.div>
      </section>
    );
  }

  return (
    <section id="booking" className="relative mx-auto mt-36 max-w-4xl px-6 pb-20">
      <div className="text-center mb-12">
        <span className="text-xs uppercase tracking-[0.25em] text-amber-500 font-semibold">Book Our Fleet</span>
        <h2 className="mt-4 text-[clamp(32px,5vw,56px)] font-bold tracking-tight">
          Request a Vehicle
        </h2>
        <p className="mt-4 text-neutral-400 max-w-lg mx-auto text-sm">
          Fill in your logistics requirements below. Our operations team will review your request and get back to you promptly.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="liquid-glass-strong border border-neutral-800 p-6 md:p-10">
        {submitError && (
          <div className="mb-6 rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
            {submitError}
          </div>
        )}

        <div className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold mb-4">Company & Contact Details</div>
        <div className="grid gap-4 md:grid-cols-2 mb-8">
          <BookingField label="Company / Business Name" field="company_name" required half form={form} set={set} errors={errors} />
          <BookingField label="Contact Person Name" field="contact_person" required half form={form} set={set} errors={errors} />
          <BookingField label="Email Address" field="email" type="email" required half form={form} set={set} errors={errors} />
          <BookingField label="Phone Number" field="phone" type="tel" required half placeholder="+91 XXXXX XXXXX" form={form} set={set} errors={errors} />
          <BookingField label="Alternate Phone" field="alternate_phone" type="tel" half form={form} set={set} errors={errors} />
          <BookingField label="Business Type" field="business_type" half placeholder="e.g. Manufacturing, E-commerce, Retail" form={form} set={set} errors={errors} />
          <BookingField label="GST Number (Optional)" field="gst_number" half placeholder="22AAAAA0000A1Z5" form={form} set={set} errors={errors} />
          <BookingField label="PAN Number (Optional)" field="pan_number" half placeholder="AAAAA0000A" form={form} set={set} errors={errors} />
        </div>

        <div className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold mb-4 border-t border-neutral-800 pt-6">Route & Vehicle Details</div>
        <div className="grid gap-4 md:grid-cols-2 mb-8">
          <BookingField label="Pickup Location" field="pickup_location" required half placeholder="City, Area, or Full Address" form={form} set={set} errors={errors} />
          <BookingField label="Drop Location" field="drop_location" required half placeholder="City, Area, or Full Address" form={form} set={set} errors={errors} />
          <div className="md:col-span-1">
            <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">
              Vehicle Type Required <span className="text-amber-500">*</span>
            </label>
            <select
              value={form.vehicle_type}
              onChange={(e) => set("vehicle_type", e.target.value)}
              className="w-full liquid-glass rounded px-4 py-3 text-sm bg-black/40 border border-white/5 focus:outline-none focus:ring-1 focus:ring-amber-500/30"
            >
              {VEHICLE_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <BookingField label="Estimated Goods Type" field="goods_type" half placeholder="e.g. FMCG, Electronics, Raw Materials" form={form} set={set} errors={errors} />
          <BookingField label="Approximate Weight" field="weight_estimate" half placeholder="e.g. 800 kg, 1.5 tons" form={form} set={set} errors={errors} />
          <div className="md:col-span-1">
            <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">Expected Date</label>
            <input
              type="date"
              value={form.required_date || ""}
              onChange={(e) => set("required_date", e.target.value)}
              className="w-full liquid-glass rounded px-4 py-3 text-sm bg-black/40 border border-white/5 focus:outline-none focus:ring-1 focus:ring-amber-500/30"
            />
          </div>
          <div className="md:col-span-1">
            <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">Urgency Level</label>
            <select
              value={form.urgency}
              onChange={(e) => set("urgency", e.target.value)}
              className="w-full liquid-glass rounded px-4 py-3 text-sm bg-black/40 border border-white/5 focus:outline-none focus:ring-1 focus:ring-amber-500/30"
            >
              {URGENCY_LEVELS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
        </div>

        <div className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold mb-4 border-t border-neutral-800 pt-6">Additional Information</div>
        <div className="grid gap-4 md:grid-cols-2 mb-8">
          <div className="md:col-span-2">
            <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">Special Requirements</label>
            <textarea
              value={form.special_requirements}
              onChange={(e) => set("special_requirements", e.target.value)}
              rows={3}
              placeholder="Any special handling, timing, or equipment requirements..."
              className="w-full liquid-glass rounded px-4 py-3 text-sm placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 resize-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1.5">Additional Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
              placeholder="Any other information you'd like us to know..."
              className="w-full liquid-glass rounded px-4 py-3 text-sm placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="liquid-glass-strong rounded px-8 py-3 text-xs uppercase tracking-widest font-semibold text-amber-400 border border-amber-500/20 hover:border-amber-500/60 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "Submitting..." : "Submit Fleet Request"}
          </button>
        </div>
      </form>
    </section>
  );
}

function OperationsCenter() {
  return (
    <section className="relative mx-auto mt-36 max-w-6xl px-6">
      <div className="liquid-glass-strong overflow-hidden p-8 md:p-12 border border-neutral-800 relative">
        <div className="absolute top-0 right-0 h-40 w-40 bg-amber-500/5 rounded-full filter blur-3xl pointer-events-none" />
        
        <div className="grid gap-12 md:grid-cols-12 items-center">
          <div className="md:col-span-7">
            <span className="text-xs uppercase tracking-[0.2em] text-amber-500 font-semibold">Consolidated Control</span>
            <h2 className="mt-4 text-3xl md:text-5xl font-bold tracking-tight text-white leading-tight">
              Scale last-mile transport seamlessly.
            </h2>
            <p className="mt-4 text-neutral-400 text-xs leading-relaxed max-w-md">
              From Tata Ace last-mile parcel drops to Mahindra Bolero heavy-crate dispatches, manage operations, driver logs, biometric audits, and automated invoicing from one unified surface.
            </p>
          </div>
          
          <div className="md:col-span-5">
            <img 
              src={fleetWarehouse} 
              alt="Akashata Roadways logistics fleet in warehouse" 
              className="w-full h-auto rounded border border-neutral-800/80 shadow-[0_4px_24px_rgba(0,0,0,0.6)] filter brightness-90"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5 bg-black px-6 py-10 text-[10px] text-neutral-500 uppercase tracking-widest font-mono">
      <div className="mx-auto flex max-w-6xl flex-col md:flex-row items-center justify-between gap-4">
        <span>© {new Date().getFullYear()} Akashata Roadways AI</span>
        <span>Built for Operators Moving India.</span>
      </div>
    </footer>
  );
}

function Home() {
  const [gatewayDismissed, setGatewayDismissed] = useState(false);

  return (
    <main className="min-h-screen bg-black text-white selection:bg-amber-500/30 overflow-x-hidden">
      {/* Cinematic Gateway — stays locked until user interaction */}
      {!gatewayDismissed && <CinematicGateway onComplete={() => setGatewayDismissed(true)} />}

      {/* Landing page content renders beneath the gateway overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1 }}
      >
        <CustomCursor />
        <Navbar />
        <Hero />
        <FleetHub />
        <Services />
        <BookingForm />
        <OperationsCenter />
        <Footer />
      </motion.div>
    </main>
  );
}

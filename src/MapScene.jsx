import { Line, OrbitControls, Stars, Text } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { place } from "./layout.js";
import { planetTexture } from "./planets.js";

function labelSpot(file) {
  if (file.kind === "sun") return [0, file.radius + 0.55, 0];
  const len = Math.hypot(file.x, file.z) || 1;
  const push = file.radius + 0.85;
  return [(file.x / len) * push, file.radius + 0.28, (file.z / len) * push];
}

function Body({ file, selected, onPick, sky, sunId }) {
  const spin = useRef();
  useFrame((_, delta) => {
    if (spin.current) spin.current.rotation.y += delta * (file.kind === "sun" ? 0.08 : 0.18);
  });
  const texture = useMemo(
    () => planetTexture(file.kind === "sun" ? sunId : file.texture, sky),
    [file, sky, sunId],
  );
  return (
    <group position={[file.x, file.y, file.z]}>
      <mesh
        ref={spin}
        onClick={(event) => {
          event.stopPropagation();
          onPick(file.path);
        }}
      >
        {file.kind === "asteroid" ? <icosahedronGeometry args={[file.radius, 0]} /> : <sphereGeometry args={[file.radius, 48, 32]} />}
        {file.kind === "sun" ? (
          <meshBasicMaterial map={texture} />
        ) : (
          <meshStandardMaterial map={texture} roughness={0.85} metalness={0.02} />
        )}
      </mesh>
      {file.ring ? (
        <mesh rotation={[Math.PI / 2.4, 0, 0.3]}>
          <ringGeometry args={[file.radius * 1.35, file.radius * 2.05, 64]} />
          <meshStandardMaterial color="#d8c39a" side={THREE.DoubleSide} transparent opacity={0.72} />
        </mesh>
      ) : null}
      {selected ? (
        <mesh>
          <sphereGeometry args={[file.radius * 1.18, 24, 16]} />
          <meshBasicMaterial color="#9fe7d4" transparent opacity={0.16} />
        </mesh>
      ) : null}
      <Text
        position={labelSpot(file)}
        fontSize={file.kind === "asteroid" ? 0.32 : 0.4}
        color="#f4f1ea"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.012}
        outlineColor="#07080c"
      >
        {file.name}
      </Text>
    </group>
  );
}

function Orbit({ radius }) {
  const points = useMemo(() => {
    const curve = [];
    for (let i = 0; i <= 96; i++) {
      const angle = (i / 96) * Math.PI * 2;
      curve.push([Math.cos(angle) * radius, 0, Math.sin(angle) * radius]);
    }
    return curve;
  }, [radius]);
  return <Line points={points} color="#3a4250" lineWidth={1} transparent opacity={0.7} />;
}

function milkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createLinearGradient(0, 0, 0, 256);
  glow.addColorStop(0, "rgba(8,10,18,0)");
  glow.addColorStop(0.42, "rgba(186,198,220,0.18)");
  glow.addColorStop(0.5, "rgba(236,232,214,0.72)");
  glow.addColorStop(0.58, "rgba(186,198,220,0.18)");
  glow.addColorStop(1, "rgba(8,10,18,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 1024;
    const y = 128 + (Math.random() - 0.5) * 70;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.7})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function MilkyBand() {
  const texture = useMemo(() => milkyTexture(), []);
  return (
    <mesh rotation={[0.72, 0.18, 0.35]} position={[0, 2, -36]}>
      <planeGeometry args={[130, 26]} />
      <meshBasicMaterial map={texture} transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Focus({ file }) {
  const { camera } = useThree();
  const until = useRef(0);
  useEffect(() => {
    until.current = performance.now() + 900;
  }, [file]);
  useFrame(() => {
    if (!file || performance.now() > until.current) return;
    const dest =
      file.kind === "sun"
        ? new THREE.Vector3(1, 11, 18)
        : new THREE.Vector3(file.x * 0.5, 7.4, file.z * 0.5 + 12);
    camera.position.lerp(dest, 0.08);
  });
  return null;
}

const SKY = {
  solar: {
    bg: "#07080c",
    stars: 1800,
    sun: "sun",
    sunRadius: 1.7,
    ambient: 0.7,
    point: "#fff4d2",
    pointPower: 28,
    dir: "#fff6e0",
  },
  alpha: {
    bg: "#120e0a",
    stars: 1500,
    sun: "sun-a",
    sunRadius: 1.45,
    ambient: 0.62,
    point: "#ffd2a0",
    pointPower: 26,
    dir: "#ffcc88",
  },
  trappist: {
    bg: "#140604",
    stars: 900,
    sun: "sun-red",
    sunRadius: 0.82,
    ambient: 0.28,
    point: "#ff4a28",
    pointPower: 18,
    dir: "#ff6a40",
  },
  milky: {
    bg: "#03040a",
    stars: 5200,
    sun: "sun",
    sunRadius: 1.55,
    ambient: 0.42,
    point: "#dce6ff",
    pointPower: 22,
    dir: "#c9d6ff",
  },
};

export function MapScene({ map, selected, onPick, sky = "solar" }) {
  const look = SKY[sky] || SKY.solar;
  const files = useMemo(() => {
    const placed = place(map).map((file) => ({ ...file }));
    const sun = placed.find((file) => file.kind === "sun");
    if (sun) sun.radius = look.sunRadius;
    if (sky === "trappist") {
      for (const file of placed) {
        if (file.kind === "sun") continue;
        file.x *= 0.7;
        file.z *= 0.7;
        if (file.orbit) file.orbit *= 0.7;
      }
    }
    return placed;
  }, [map, sky, look.sunRadius]);
  const byPath = useMemo(() => new Map(files.map((file) => [file.path, file])), [files]);
  const orbits = [...new Set(files.filter((file) => file.orbit).map((file) => file.orbit))];
  const focus = selected ? byPath.get(selected) : null;
  return (
    <Canvas key={sky} dpr={[1, 2]} camera={{ position: [1, 11, 18], fov: 40 }} onCreated={({ gl }) => gl.setClearColor(look.bg)}>
      <color attach="background" args={[look.bg]} />
      <ambientLight intensity={look.ambient} />
      <pointLight position={[0, 0, 0]} intensity={look.pointPower} distance={90} color={look.point} />
      <directionalLight position={[4, 8, 10]} intensity={0.8} color={look.dir} />
      <Stars radius={80} depth={30} count={look.stars} factor={3} saturation={0} fade speed={0.3} />
      {sky === "milky" ? <MilkyBand /> : null}
      {orbits.map((radius) => (
        <Orbit key={radius} radius={radius} />
      ))}
      {files.map((file) => (
        <Body
          key={file.path}
          file={file}
          selected={file.path === selected}
          onPick={onPick}
          sky={sky}
          sunId={look.sun}
        />
      ))}
      {(map.edges || []).map((edge) => {
        const from = byPath.get(edge.from);
        const to = byPath.get(edge.to);
        if (!from || !to) return null;
        const hot = selected && (edge.from === selected || edge.to === selected);
        return (
          <Line
            key={edge.from + ">" + edge.to}
            points={[
              [from.x, from.y, from.z],
              [to.x, to.y, to.z],
            ]}
            color={hot ? "#e7fff6" : "#8fe0cc"}
            lineWidth={hot ? 2.6 : 1.2}
            transparent
            opacity={selected && !hot ? 0.28 : 1}
            dashed
            dashSize={0.28}
            gapSize={0.18}
          />
        );
      })}
      <Focus file={focus} />
      <OrbitControls makeDefault enableDamping={false} target={[0, 0, 0]} />
    </Canvas>
  );
}

export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 256 256"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M32 64c0-17.7 14.3-32 32-32h160v40c0 8.8-7.2 16-16 16H32V64Z"
        fill="currentColor"
      />
      <path
        d="M100 72h56v128c0 13.3-10.7 24-24 24h-8c-13.3 0-24-10.7-24-24V72Z"
        fill="currentColor"
      />
      <path
        d="M56 104h144v24c0 13.3-10.7 24-24 24H32v-24c0-13.3 10.7-24 24-24Z"
        fill="#BFA0DE"
      />
      <path d="M100 104h56v48h-56z" fill="currentColor" />
      <path d="M176 32h48v24c0 17.7-14.3 32-32 32h-16V32Z" fill="#D9F279" />
    </svg>
  );
}

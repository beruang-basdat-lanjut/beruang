export default function BearMark({
  size = 40,
  className,
  title,
  eyeColor = "#173c31",
}: {
  size?: number;
  className?: string;
  title?: string;
  eyeColor?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path
        d="M9.4 8.1 6.7 14.4A13.4 13.4 0 0 0 4 23.5C4 31 11 36 20 36s16-5 16-12.5c0-3.6-1-7.1-2.7-9.1l-2.7-6.3-6.4 4.2h-8.4L9.4 8.1Z"
        fill="currentColor"
      />
      <circle cx="14.6" cy="22.2" r="1.9" fill={eyeColor} />
      <circle cx="25.4" cy="22.2" r="1.9" fill={eyeColor} />
      <path
        d="M16.3 27.6c2.1 1.4 5.3 1.4 7.4 0"
        fill="none"
        stroke={eyeColor}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M19 30.8h2" fill="none" stroke={eyeColor} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

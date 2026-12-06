export function BrandLogo({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const isDark = variant === 'dark';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M18 2L31 8.5V17.5C31 25.4 25.4 31.8 18 34C10.6 31.8 5 25.4 5 17.5V8.5L18 2Z"
          fill={isDark ? '#1E293B' : '#FFF5F5'}
          stroke="#E53935"
          strokeWidth="2"
        />
        <path
          d="M18 9.2C18 9.2 13 15.1 13 18.8C13 21.6 15.2 23.8 18 23.8C20.8 23.8 23 21.6 23 18.8C23 15.1 18 9.2 18 9.2Z"
          fill="#E53935"
        />
        <path
          d="M14.8 19.1H16.6L17.5 16.9L18.7 21.1L19.6 19.1H21.2"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#263238]'}`}>
        HealthCheck <span className={isDark ? 'text-[#EF5350]' : 'text-[#E53935]'}>Labs</span>
      </span>
    </span>
  );
}

interface CoffeeLogoProps {
  className?: string;
  inverted?: boolean;
}

export function CoffeeLogo({ className = '', inverted = false }: CoffeeLogoProps) {
  const ink = inverted ? '#F7F3EC' : '#3B2418';
  const accent = '#C89B5C';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M7 13H22V19C22 23.4183 18.4183 27 14 27C9.58172 27 6 23.4183 6 19V14C6 13.4477 6.44772 13 7 13Z"
          stroke={ink}
          strokeWidth="1.8"
        />
        <path
          d="M22 15H24C25.6569 15 27 16.3431 27 18C27 19.6569 25.6569 21 24 21H21.7"
          stroke={ink}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path d="M11 8.5C11 7 12.2 6.5 12.2 5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M15.5 9C15.5 7.2 16.8 6.5 16.8 4.8" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M4 28H24" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span
        className={`font-display text-2xl font-semibold tracking-tight leading-none ${
          inverted ? 'text-[#F7F3EC]' : 'text-[#3B2418]'
        }`}
      >
        Coffee Gonya
      </span>
    </span>
  );
}

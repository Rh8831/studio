import type { Config } from "tailwindcss";

export default {
    darkMode: ["class"],
    content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: "1rem",
        sm: "2rem",
        lg: "4rem",
        xl: "5rem",
      },
    },
  	extend: {
  		colors: {
        'nebula-bg': 'hsl(var(--nebula-bg-hsl))',
        'nebula-card-bg': 'hsl(var(--nebula-card-bg-hsl))',
        'nebula-primary': 'hsl(var(--nebula-primary-hsl))',
        'nebula-secondary': 'hsl(var(--nebula-secondary-hsl))',
        'nebula-accent': 'hsl(var(--nebula-accent-hsl))', // General accent, can be purple or green
        'nebula-green-accent': 'hsl(var(--nebula-green-accent-hsl))', // Specific green for status
        'nebula-foreground': 'hsl(var(--nebula-foreground-hsl))',
        'nebula-muted-foreground': 'hsl(var(--nebula-muted-foreground-hsl))',
        'nebula-border': 'hsl(var(--nebula-border-hsl))',
        
        // Existing ShadCN variables, will be overridden by globals.css for Nebula theme
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))'
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))'
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))'
        }
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
      fontFamily: {
        sans: ['var(--font-inter)', 'sans-serif'],
        heading: ['var(--font-rajdhani)', 'sans-serif'],
      },
  		keyframes: {
  			'accordion-down': {
  				from: { height: '0' },
  				to: { height: 'var(--radix-accordion-content-height)' }
  			},
  			'accordion-up': {
  				from: { height: 'var(--radix-accordion-content-height)' },
  				to: { height: '0' }
  			},
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' }, // Reduced float amount
        },
        glowPulse: {
          '0%, 100%': { opacity: '0.7', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.03)' },
        },
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
        'float': 'float 8s ease-in-out infinite',
        'pulse-slow': 'glowPulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
  		},
      boxShadow: {
        'glow-primary': '0 0 15px hsl(var(--nebula-primary-hsl), 0.6), 0 0 20px hsl(var(--nebula-primary-hsl), 0.4)',
        'glow-secondary': '0 0 15px hsl(var(--nebula-secondary-hsl), 0.6), 0 0 20px hsl(var(--nebula-secondary-hsl), 0.4)',
        'glow-accent': '0 0 15px hsl(var(--nebula-accent-hsl), 0.6), 0 0 20px hsl(var(--nebula-accent-hsl), 0.4)',
      }
  	}
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;

'use client'

interface BadgeProps {
  text: string;
  color?: string;
  variant?: 'solid' | 'outline';
}

// Both variants are soft tinted pills (light fill, darker text of the same hue) so status chips
// read the same across every table instead of shouting in saturated colour.
export default function Badge({ text, color = '#3b82f6', variant = 'solid' }: BadgeProps) {
  const textColor = `color-mix(in srgb, ${color} 72%, black)`;
  if (variant === 'outline') {
    return (
      <span
        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border"
        style={{ color: textColor, borderColor: color + '40', backgroundColor: color + '10' }}
      >
        {text}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium"
      style={{ color: textColor, backgroundColor: color + '24' }}
    >
      {text}
    </span>
  );
}

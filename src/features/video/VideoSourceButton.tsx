import { useId, type ComponentProps } from 'react';
import './audioPanel.css';

type Props = ComponentProps<'button'> & { comingSoon: boolean };

export function VideoSourceButton({ comingSoon, ...props }: Props) {
  const tooltipId = useId();
  if (!comingSoon) return <button {...props}/>;

  return (
    <span className="video-source-preview">
      <button {...props} disabled aria-describedby={tooltipId}/>
      <span id={tooltipId} role="tooltip">Coming soon</span>
    </span>
  );
}

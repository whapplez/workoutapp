import React from 'react';
import type { WorkoutIconKey } from '../types';

interface IconProps {
  size?: number;
  className?: string;
}

export function WorkoutIcon({ icon, size = 18, className }: IconProps & { icon: WorkoutIconKey }) {
  switch (icon) {
    case 'bolt':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path fill="currentColor" d="M13.5 2.5L5.5 13.5H11.5L10.5 21.5L18.5 10.5H12.5L13.5 2.5Z" />
        </svg>
      );
    case 'pull':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 5.5H19M7.5 13.5L12 9L16.5 13.5M12 9V19.5"
          />
        </svg>
      );
    case 'leg':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path fill="currentColor" d="M8.5 4H12.8L16.4 10.5L13.8 17.2L17.4 18.6V20.2H10L11.7 11.7L7.4 7L8.5 4Z" />
        </svg>
      );
    case 'barbell':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M4.8 7H7.3V17H4.8V7ZM8.1 9.1H9.9V14.9H8.1V9.1ZM14.1 9.1H15.9V14.9H14.1V9.1ZM16.7 7H19.2V17H16.7V7ZM2.6 11.1H4.8V12.9H2.6V11.1ZM9.9 11.1H14.1V12.9H9.9V11.1ZM19.2 11.1H21.4V12.9H19.2V11.1Z"
          />
        </svg>
      );
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path fill="currentColor" d="M12 3C12.9 8.7 15.3 11.1 21 12C15.3 12.9 12.9 15.3 12 21C11.1 15.3 8.7 12.9 3 12C8.7 11.1 11.1 8.7 12 3Z" />
        </svg>
      );
    case 'kettlebell':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" d="M8.5 9.5C8.5 6.8 10 5 12 5C14 5 15.5 6.8 15.5 9.5" />
          <path fill="currentColor" d="M6.2 12.5C6.2 10 8.5 8.5 12 8.5C15.5 8.5 17.8 10 17.8 12.5C17.8 15.8 16.5 18.8 14.8 19.5H9.2C7.5 18.8 6.2 15.8 6.2 12.5Z" />
        </svg>
      );
    case 'dial20':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="2.2" />
          <path fill="currentColor" d="M12 12V4.5A7.5 7.5 0 0 1 18.5 15.75L12 12Z" />
        </svg>
      );
    case 'activity':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="3 12.5 7.5 12.5 10.2 6 13.8 18 16.5 12.5 21 12.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function TrashIcon({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="trash-lid">
        <line x1="4.5" y1="6.5" x2="19.5" y2="6.5" />
        <path d="M9 6.5V4.8C9 4.2 9.4 3.8 10 3.8H14C14.6 3.8 15 4.2 15 4.8V6.5" />
      </g>
      <path d="M6.5 6.5L7.4 18.7C7.5 19.6 8.2 20.2 9.1 20.2H14.9C15.8 20.2 16.5 19.6 16.6 18.7L17.5 6.5" />
      <line x1="10.2" y1="10.5" x2="10.4" y2="16.3" />
      <line x1="13.8" y1="10.5" x2="13.6" y2="16.3" />
    </svg>
  );
}

export function CheckIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="5 12.5 10 17.5 19 7.5" />
    </svg>
  );
}

export function ChevronLeft({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export function ChevronRight({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function PlusIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function SwapIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="17 2 21 6 17 10" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 22 3 18 7 14" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

export function InfoIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="11" x2="12" y2="16" />
      <circle cx="12" cy="7.8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CalendarTabIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
      <line x1="8" y1="2.5" x2="8" y2="6" />
      <line x1="16" y1="2.5" x2="16" y2="6" />
    </svg>
  );
}

export function RoutinesTabIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="14" y2="17" />
    </svg>
  );
}

export function RecordsTabIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 18 8.5 11.5 13 15 21 6.5" />
      <polyline points="16.5 6.5 21 6.5 21 11" />
    </svg>
  );
}

export function CloseIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

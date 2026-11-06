'use client';

import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  /** A control inside the right edge of the field, such as a show-password toggle. */
  trailing?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, trailing, className = '', id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id || autoId;
    const errorId = `${inputId}-error`;

    return (
      <div className="w-full">
        {label && (
          <label className="field__label" htmlFor={inputId}>
            {label}
          </label>
        )}
        <div className="field__box">
          <input
            ref={ref}
            id={inputId}
            className={`field__input ${trailing ? 'field__input--trailing' : ''} ${className}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            {...props}
          />
          {trailing && <div className="field__trailing">{trailing}</div>}
        </div>
        {error && (
          <p className="field__error" id={errorId}>
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;

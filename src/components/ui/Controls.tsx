import {
  forwardRef,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>((props, ref) => <input ref={ref} {...props} />);
Input.displayName = "Input";
export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>((props, ref) => <select ref={ref} {...props} />);
Select.displayName = "Select";
export function RangeSlider(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
) {
  return <Input {...props} type="range" />;
}
export function Card({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`panel ${className}`} />;
}

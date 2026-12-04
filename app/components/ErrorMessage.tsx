interface ErrorMessageProps {
  children: React.ReactNode;
}

export function ErrorMessage({ children }: ErrorMessageProps) {
  return (
    <div className="text-center py-8">
      <p className="text-red-600 text-xl">{children}</p>
    </div>
  );
}

"use client";

// a select that submits its form as soon as it changes; without JS the form's own button still works
export default function SubmitSelect(props: React.ComponentProps<"select">) {
  return <select {...props} data-nodraft onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

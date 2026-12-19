import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = (props: ToasterProps) => (
  <Sonner theme="light" richColors closeButton className="toaster group" {...props} />
)

export { Toaster }

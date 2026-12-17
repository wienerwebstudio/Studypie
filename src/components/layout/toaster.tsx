"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="top-center"
      offset={16}
      mobileOffset={{ top: 64 }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-border !bg-card !text-card-foreground !shadow-lift !font-sans !text-[0.92rem]",
          title: "!font-heading !font-bold",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-xl",
        },
      }}
    />
  );
}

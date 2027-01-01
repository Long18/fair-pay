import { useTranslation } from "react-i18next"
import * as React from "react"
import { useMediaQuery } from "@/hooks/ui/use-media-query"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { HeaderPeek } from "@/components/brand/paper"
import { cn } from "@/lib/utils"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"

interface ResponsiveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: React.ReactNode
  showCancel?: boolean
  className?: string
  /** The receipt looks over the line under the title. For the flows about money. */
  peek?: boolean
}

/** Title on the stub of the receipt, the form below the tear line. */
const PEEK_HEADER = "relative border-b-2 border-dashed pb-4 pr-32 text-left"

export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  showCancel = false,
  className,
  peek = false,
}: ResponsiveDialogProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery("(min-width: 768px)")

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            className,
            "flex max-h-[90dvh] flex-col overflow-hidden"
          )}
        >
          <DialogHeader className={cn("shrink-0", peek && PEEK_HEADER)}>
            <DialogTitle>{title}</DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title}</DialogDescription>
            )}
            {peek ? <HeaderPeek /> : null}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {children}
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85dvh]">
        <DrawerHeader className={cn("shrink-0 text-left", peek && cn(PEEK_HEADER, "mx-4 mb-3 px-0"))}>
          <DrawerTitle>{title}</DrawerTitle>
          {description ? (
            <DrawerDescription>{description}</DrawerDescription>
          ) : (
            <DrawerDescription className="sr-only">{title}</DrawerDescription>
          )}
          {peek ? <HeaderPeek /> : null}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4">
          {children}
        </div>
        {showCancel && (
          <DrawerFooter className="pt-2">
            <DrawerClose asChild>
              <Button variant="outline">{t("common.cancel")}</Button>
            </DrawerClose>
          </DrawerFooter>
        )}
      </DrawerContent>
    </Drawer>
  )
}

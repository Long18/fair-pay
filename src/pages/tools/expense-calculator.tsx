import { INKS, type Ink } from "@/components/brand/tear";
import { BrandScene } from "@/components/brand/brand-scene";
import { Fragment, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { setSeoMeta } from "@/lib/seo";
import { Paper, PeekingReceipt, Perforation } from "@/components/brand/paper";
import { ShareStrip } from "@/modules/expenses/components/share-strip";

const COLOURS = Object.keys(INKS) as Ink[];

export default function ExpenseCalculator() {
  const { t } = useTranslation();
  const [amount, setAmount] = useState<string>("");
  const [people, setPeople] = useState<string>("2");
  const [ratioMode, setRatioMode] = useState(false);
  const [ratios, setRatios] = useState<string[]>(["1", "1"]);
  const [currency, setCurrency] = useState("VND");

  useEffect(() => {
    setSeoMeta({
      title: t("tools.calculator.seoTitle", "FairPay — Chia tiền miễn phí"),
      description: t("tools.calculator.seoDescription", "Tính toán chia tiền nhanh chóng và dễ dàng với FairPay"),
      ogTitle: t("tools.calculator.seoTitle", "FairPay — Chia tiền miễn phí"),
      ogDescription: t("tools.calculator.seoDescription", "Tính toán chia tiền nhanh chóng và dễ dàng với FairPay"),
      ogUrl: window.location.href,
    });
  }, [t]);

  const totalAmount = parseFloat(amount) || 0;
  const numPeople = Math.max(2, Math.min(20, parseInt(people) || 2));

  const computedShares = (() => {
    if (totalAmount <= 0 || numPeople < 2) return [];
    if (!ratioMode) {
      const share = totalAmount / numPeople;
      return Array.from({ length: numPeople }, (_, i) => ({
        label: t("tools.calculator.personN", { n: i + 1, defaultValue: `Người ${i + 1}` }),
        amount: share,
      }));
    }
    const ratioNums = ratios.slice(0, numPeople).map((r) => parseFloat(r) || 1);
    const totalRatio = ratioNums.reduce((a, b) => a + b, 0);
    return ratioNums.map((r, i) => ({
      label: t("tools.calculator.personN", { n: i + 1, defaultValue: `Người ${i + 1}` }),
      amount: (r / totalRatio) * totalAmount,
    }));
  })();

  const handlePeopleChange = (val: string) => {
    setPeople(val);
    const n = parseInt(val) || 2;
    setRatios((prev) => {
      const next = [...prev];
      while (next.length < n) next.push("1");
      return next.slice(0, n);
    });
  };

  const fmt = (n: number) =>
    new Intl.NumberFormat("vi-VN", { style: "currency", currency, maximumFractionDigits: currency === "VND" ? 0 : 2 }).format(n);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/30 flex flex-col">
      {/* Header */}
      <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto max-w-3xl px-4 py-3 flex items-center justify-between">
          <Link to="/" className="text-lg font-bold text-primary">FairPay</Link>
          <Button asChild size="sm">
            <Link to="/login">{t("tools.calculator.signIn", "Đăng nhập")}</Link>
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-4 py-10 flex-1">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold mb-2">{t("tools.calculator.title", "Chia tiền miễn phí")}</h1>
          <p className="text-muted-foreground">{t("tools.calculator.subtitle", "Tính toán chia tiền tức thì — không cần đăng nhập")}</p>
        </div>

        <div className="grid gap-x-6 gap-y-16 md:grid-cols-2">
          {/* Input Card */}
          <Card className="self-start rounded-[1.25rem] border-0">
            <CardHeader>
              <CardTitle className="text-base">{t("tools.calculator.inputTitle", "Nhập thông tin")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{t("tools.calculator.totalAmount", "Tổng tiền")}</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="flex-1"
                  />
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="border rounded-md px-2 text-sm bg-background"
                  >
                    <option value="VND">VND</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("tools.calculator.numberOfPeople", "Số người")} ({numPeople})</Label>
                <Input
                  type="number"
                  min="2"
                  max="20"
                  value={people}
                  onChange={(e) => handlePeopleChange(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="ratio-mode"
                  checked={ratioMode}
                  onChange={(e) => setRatioMode(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <Label htmlFor="ratio-mode" className="cursor-pointer font-normal">
                  {t("tools.calculator.splitByRatio", "Chia theo tỉ lệ")}
                </Label>
              </div>

              {ratioMode && (
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("tools.calculator.ratios", "Tỉ lệ từng người")}</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {Array.from({ length: numPeople }).map((_, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <span className="w-16 text-xs text-muted-foreground">{t("tools.calculator.personN", { n: i + 1, defaultValue: `Người ${i + 1}` })}</span>
                        <Input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={ratios[i] ?? "1"}
                          onChange={(e) => {
                            const next = [...ratios];
                            next[i] = e.target.value;
                            setRatios(next);
                          }}
                          aria-label={t("tools.calculator.personN", { n: i + 1, defaultValue: `Người ${i + 1}` })}
                          className="h-11 text-base"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results Card */}
          <div className="space-y-4">
            <Paper className="pb-4 pt-6">
              {computedShares.length > 0 ? <PeekingReceipt mood="happy" className="w-[6.5rem] md:right-8 md:w-[7.5rem]" /> : null}
              <h2 className="text-base font-semibold">{t("tools.calculator.result", "Kết quả")}</h2>
              {computedShares.length === 0 ? (
                <div className="py-4 text-center text-sm text-muted-foreground">
                  <BrandScene name="calc" className="mx-auto mb-3" />
                  <p>{t("tools.calculator.enterAmount", "Nhập số tiền để xem kết quả")}</p>
                </div>
              ) : (
                <>
                  <p className="mb-4 mt-1 break-words text-3xl font-bold tabular-nums">{fmt(totalAmount)}</p>
                  <ShareStrip plain pieces={computedShares.map((share, i) => ({ id: String(i), name: share.label, mark: String(i + 1), ink: COLOURS[i % COLOURS.length], share: share.amount, paid: share.amount }))} currency={currency} />
                  <Perforation className="mb-1 mt-5" />
                  {computedShares.map((share, i) => (
                    <Fragment key={share.label}>
                      {i > 0 ? <Perforation /> : null}
                      <div className="flex min-h-12 items-center justify-between gap-3 py-2">
                        <span className="text-sm font-medium">{share.label}</span>
                        <span className="min-w-0 break-words text-right font-bold tabular-nums">{fmt(share.amount)}</span>
                      </div>
                    </Fragment>
                  ))}
                </>
              )}
            </Paper>

            {computedShares.length > 0 && (
              <Card className="rounded-[1.25rem] border-0 bg-primary/10">
                <CardContent className="pt-6">
                  <p className="text-sm text-center mb-3">
                    {t("tools.calculator.saveCta", "Lưu và theo dõi khoản chia tiền này với FairPay")}
                  </p>
                  <Button asChild className="w-full">
                    <Link to="/register">
                      {t("tools.calculator.saveButton", "Lưu vào FairPay — Miễn phí")}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        <p>© 2026 FairPay · <Link to="/" className="hover:underline">fairpay.app</Link></p>
      </footer>
    </div>
  );
}

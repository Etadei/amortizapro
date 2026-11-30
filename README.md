# AmortizaPro

PWA mobile-first (iPhone/Safari) para gestão e simulação de amortização extraordinária de financiamentos imobiliários no padrão Caixa (SAC/Price).

- Importa a proposta/planilha da Caixa em PDF (extração local via pdf.js — nada sai do dispositivo) ou cadastro manual.
- Motor SAC Caixa: amortização = saldo / prazo restante; juros = saldo × nominal/12; MIP por faixa etária sobre o saldo após amortização; DFI e taxa de administração fixos.
- Ajuste de saldo real (TR) por mês, aportes confirmados vs. cenários planejados, bola de neve reversa, meta de quitação.
- Dados em `localStorage`; backup JSON e planilha CSV.

```bash
npm install
npm run dev      # desenvolvimento
npm test         # testes do motor de cálculo
npm run build    # build de produção (dist/)
```

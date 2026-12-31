/**
 * Простая математика ставки. `pot` — банк до ставки, `bet` — размер ставки, доли от 0 до 1.
 * Считается, что после ставки и колла руки доходят до вскрытия без новых ставок.
 */

/** Сколько фолдов нужно, чтобы ставка с безнадёжной рукой вышла в ноль. */
export const foldsNeeded = (pot: number, bet: number): number => bet / (pot + bet)

/** Сколько эквити нужно, чтобы колл вышел в ноль. */
export const equityNeeded = (pot: number, bet: number): number => bet / (pot + 2 * bet)

export const callEv = (pot: number, bet: number, equity: number): number => equity * (pot + 2 * bet) - bet

export const bluffEv = (pot: number, bet: number, folds: number): number => folds * pot - (1 - folds) * bet

/** Ответы оппонента на ставку; в сумме 1. */
export interface Response {
  folds: number
  calls: number
  raises: number
}

/** Моя ставка: фолд отдаёт банк, при колле решает эквити, на рейз я сдаюсь. */
export const betEv = (pot: number, bet: number, { folds, calls, raises }: Response, equityWhenCalled: number): number =>
  folds * pot + calls * callEv(pot, bet, equityWhenCalled) - raises * bet

export const checkEv = (pot: number, equity: number): number => equity * pot

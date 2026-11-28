
import { Injectable, BadGatewayException } from '@nestjs/common';

type RateType = 'sellNotes';

interface ScbExchangeRate {
  runDate: string;
  runTime: string;
  curCode: string;
  curName: string;
  sellNotes: string;
  recNo: string;
}

interface ScbExchangeResponse {
  exchangeRates: ScbExchangeRate[];
  timestamps?: { runDate: string; runTime: string; displayedRunTime?: string }[];
  date?: string;
  time?: string;
  notes?: string[];
}

interface CurrencyConfig {
  code: string;
  country: string;
  displayCurrency: string;
  denomination: number;
  scbRateCode: string;
  sourceUnit: number;
  enabled: boolean;
}

interface ExchangeRate {
  currency: string;
  country: string;
  denomination: number;
  rateType: RateType;
  sourceRate: string;
  sourceUnit: number;
  rateToTHB: string;
  inverseRate: string;
  effectiveDate: string;
  effectiveTime: string;
  source: 'SCB';
}

@Injectable()
export class ExchangeRateService {
  private readonly baseUrl = 'https://www.scb.co.th/services/scb/exchangeRateService';
  private readonly pageId = '2ea9c13a-6fb9-4a75-9abd-87ef79ee71cc,907ab931-1989-41b4-b599-10bff5593570';
  private readonly timeoutMs = 15000;
  private readonly fallbackDays = 10;

  private readonly currencyMapping: CurrencyConfig[] = [
    { country: 'U.S.A.', code: 'USD', displayCurrency: 'USD', denomination: 1, scbRateCode: 'USD', sourceUnit: 1, enabled: true },
    { country: 'EURO', code: 'EUR', displayCurrency: 'EUR', denomination: 1, scbRateCode: 'EUR', sourceUnit: 1, enabled: true },
    { country: 'UNITED KINGDOM', code: 'GBP', displayCurrency: 'GBP', denomination: 1, scbRateCode: 'GBP', sourceUnit: 1, enabled: true },
    { country: 'JAPAN', code: 'JPY', displayCurrency: 'JPY', denomination: 1, scbRateCode: 'JPY', sourceUnit: 100, enabled: true },
    { country: 'SINGAPORE', code: 'SGD', displayCurrency: 'SGD', denomination: 1, scbRateCode: 'SGD', sourceUnit: 1, enabled: true },
    { country: 'HONGKONG', code: 'HKD', displayCurrency: 'HKD', denomination: 1, scbRateCode: 'HKD', sourceUnit: 1, enabled: true },
    { country: 'BRUNEI', code: 'BND', displayCurrency: 'BND', denomination: 1, scbRateCode: 'BND', sourceUnit: 1, enabled: true },
    { country: 'AUSTRALIA', code: 'AUD', displayCurrency: 'AUD', denomination: 1, scbRateCode: 'AUD', sourceUnit: 1, enabled: true },
    { country: 'CANADA', code: 'CAD', displayCurrency: 'CAD', denomination: 1, scbRateCode: 'CAD', sourceUnit: 1, enabled: true },
    { country: 'SWITZERLAND', code: 'CHF', displayCurrency: 'CHF', denomination: 1, scbRateCode: 'CHF', sourceUnit: 1, enabled: true },
    { country: 'CHINA', code: 'CNY', displayCurrency: 'CNY*', denomination: 1, scbRateCode: 'CNY', sourceUnit: 1, enabled: true },
    { country: 'KOREA', code: 'KRW', displayCurrency: 'KRW*', denomination: 1, scbRateCode: 'KRW', sourceUnit: 1, enabled: true },
    { country: 'NEW ZEALAND', code: 'NZD', displayCurrency: 'NZD', denomination: 1, scbRateCode: 'NZD', sourceUnit: 1, enabled: true },
    { country: 'SAUDI ARABIA', code: 'SAR', displayCurrency: 'SAR', denomination: 1, scbRateCode: 'SAR', sourceUnit: 1, enabled: true },
    { country: 'TAIWAN', code: 'TWD', displayCurrency: 'TWD', denomination: 1, scbRateCode: 'TWD', sourceUnit: 1, enabled: true },
    { country: 'SOUTH AFRICA', code: 'ZAR', displayCurrency: 'ZAR', denomination: 1, scbRateCode: 'ZAR', sourceUnit: 1, enabled: true },
    { country: 'UNITED ARAB EMIRATES', code: 'AED', displayCurrency: 'AED', denomination: 1, scbRateCode: 'AED', sourceUnit: 1, enabled: true },
  ];

  /**
   * ดึงอัตราแลกเปลี่ยน SCB และแปลงเป็น THB ต่อ 1 หน่วยเงินต่างประเทศ
   * ระบุ date เป็น YYYY-MM-DD เพื่อขอข้อมูลของวันนั้นโดยตรง
   */
  async getRates(date?: string): Promise<ExchangeRate[]> {
    const data = await this.getScbData(date);
    return this.normalizeRates(data);
  }

  /**
   * ดึง latest ก่อน หากไม่มีข้อมูลจะค้น history ย้อนหลังทีละวัน
   */
  private async getScbData(date?: string): Promise<ScbExchangeResponse> {
    if (date) {
      this.validateDate(date);
      const historical = await this.fetchRates('history.json', date);

      if (!historical.exchangeRates.length) {
        throw new BadGatewayException(`SCB ไม่มีข้อมูลอัตราแลกเปลี่ยนสำหรับวันที่ ${date}`);
      }

      return historical;
    }

    const latest = await this.fetchRates('latest.json');

    if (latest.exchangeRates.length) {
      return latest;
    }

    const today = this.getBangkokDate();

    for (let daysAgo = 1; daysAgo <= this.fallbackDays; daysAgo++) {
      const historyDate = this.addDays(today, -daysAgo);

      try {
        const historical = await this.fetchRates('history.json', historyDate);

        if (historical.exchangeRates.length) {
          return historical;
        }
      } catch {
        // ข้ามวันที่ดึงข้อมูลไม่ได้ แล้วลองวันก่อนหน้า
      }
    }

    throw new BadGatewayException(
      `ไม่พบข้อมูลอัตราแลกเปลี่ยนจาก SCB ภายใน ${this.fallbackDays} วันย้อนหลัง`,
    );
  }

  private async fetchRates(
    endpoint: 'latest.json' | 'history.json',
    date?: string,
  ): Promise<ScbExchangeResponse> {
    const url = new URL(`${this.baseUrl}/${endpoint}`);
    url.searchParams.set('lang', 'en');
    url.searchParams.set('page', this.pageId);

    if (date) {
      url.searchParams.set('date', date);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`SCB API returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as ScbExchangeResponse;

      if (!data || !Array.isArray(data.exchangeRates)) {
        throw new Error('SCB API returned an unexpected response format');
      }

      return data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new BadGatewayException(`ไม่สามารถดึงข้อมูลจาก SCB ได้: ${message}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Normalize เป็น THB ต่อ 1 หน่วยเงินต่างประเทศ
   * rateToTHB = sourceRate / sourceUnit
   */
  private normalizeRates(data: ScbExchangeResponse): ExchangeRate[] {
    const normalized: ExchangeRate[] = [];

    for (const config of this.currencyMapping) {
      if (!config.enabled) continue;

      const raw = data.exchangeRates.find(
        (item) => item.curCode === config.scbRateCode,
      );

      if (!raw || !this.isValidRate(raw.sellNotes)) {
        continue;
      }

      const sourceRate = Number(raw.sellNotes);
      const rateToTHB = sourceRate / config.sourceUnit;

      if (!Number.isFinite(rateToTHB) || rateToTHB <= 0) {
        continue;
      }

      normalized.push({
        currency: config.displayCurrency,
        country: config.country,
        denomination: config.denomination,
        rateType: 'sellNotes',
        sourceRate: raw.sellNotes,
        sourceUnit: config.sourceUnit,
        rateToTHB: rateToTHB.toFixed(8),
        inverseRate: (1 / rateToTHB).toFixed(8),
        effectiveDate: raw.runDate || this.getBangkokDate(),
        effectiveTime: raw.runTime || data.time || '',
        source: 'SCB',
      });
    }

    if (!normalized.length) {
      throw new BadGatewayException('ไม่พบอัตรา sellNotes ที่ใช้งานได้ในข้อมูล SCB');
    }

    return normalized;
  }

  private isValidRate(value: string | undefined): boolean {
    return !!value && value !== '-' && Number.isFinite(Number(value)) && Number(value) > 0;
  }

  private validateDate(date: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadGatewayException('รูปแบบวันที่ไม่ถูกต้อง ต้องใช้ YYYY-MM-DD');
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      throw new BadGatewayException('วันที่ไม่ถูกต้อง');
    }
  }

  private getBangkokDate(): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;

    if (!year || !month || !day) {
      throw new BadGatewayException('ไม่สามารถระบุวันที่ปัจจุบันในประเทศไทยได้');
    }

    return `${year}-${month}-${day}`;
  }

  private addDays(date: string, amount: number): string {
    const result = new Date(`${date}T00:00:00.000Z`);
    result.setUTCDate(result.getUTCDate() + amount);
    return result.toISOString().slice(0, 10);
  }
}

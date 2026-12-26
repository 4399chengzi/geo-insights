import { useState, type FC } from 'react';
import dayjs from 'dayjs';
import { Calendar } from '@client/src/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/components/ui/popover';

export interface RangePickerValue {
  start: string;
  end: string;
}

interface RangePickerProps {
  value: RangePickerValue;
  min: string;
  max: string;
  onChange: (value: RangePickerValue) => void;
}

interface QuickOption {
  label: string;
  days: number | null;
}

const QUICK_OPTIONS: QuickOption[] = [
  { label: '最近 7 天', days: 7 },
  { label: '最近 14 天', days: 14 },
  { label: '最近 30 天', days: 30 },
  { label: '全部窗口', days: null },
];

const toDate = (value: string): Date | undefined =>
  value ? dayjs(value).toDate() : undefined;

const buildQuickRange = (
  option: QuickOption,
  min: string,
  max: string,
): RangePickerValue => {
  const latest = dayjs(max);
  if (option.days === null) {
    return { start: min, end: latest.format('YYYY-MM-DD') };
  }
  const earliest = dayjs(min);
  const candidate = latest.subtract(option.days - 1, 'day');
  const start = candidate.isBefore(earliest) ? earliest : candidate;
  return { start: start.format('YYYY-MM-DD'), end: latest.format('YYYY-MM-DD') };
};

const triggerClass =
  'm3-field md-label-large inline-flex h-10 min-w-0 flex-1 items-center justify-center whitespace-nowrap px-3 text-md-on-surface sm:flex-none';

const RangePicker: FC<RangePickerProps> = ({ value, min, max, onChange }) => {
  const [startOpen, setStartOpen] = useState<boolean>(false);
  const [endOpen, setEndOpen] = useState<boolean>(false);

  const disabledRange = [
    { before: dayjs(min).toDate() },
    { after: dayjs(max).toDate() },
  ];

  const handleStartSelect = (date?: Date): void => {
    if (!date) return;
    const next = dayjs(date).format('YYYY-MM-DD');
    setStartOpen(false);
    if (next > value.end) {
      onChange({ start: value.end, end: next });
      return;
    }
    onChange({ start: next, end: value.end });
  };

  const handleEndSelect = (date?: Date): void => {
    if (!date) return;
    const next = dayjs(date).format('YYYY-MM-DD');
    setEndOpen(false);
    if (next < value.start) {
      onChange({ start: next, end: value.start });
      return;
    }
    onChange({ start: value.start, end: next });
  };

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
      <div
        role="group"
        aria-label="快捷日期范围"
        className="dashboard-chips no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto"
      >
        {QUICK_OPTIONS.map((option) => {
          const target = buildQuickRange(option, min, max);
          const active = target.start === value.start && target.end === value.end;
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(target)}
              className="m3-chip md-label-medium h-8 shrink-0 px-3"
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <Popover open={startOpen} onOpenChange={setStartOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label="开始日期" className={triggerClass}>
              {value.start}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="w-auto max-w-[calc(100vw_-_1.5rem)] overflow-x-auto p-0"
          >
            <Calendar
              mode="single"
              numberOfMonths={1}
              className="[--cell-size:2rem]"
              selected={toDate(value.start)}
              onSelect={handleStartSelect}
              disabled={disabledRange}
              autoFocus
            />
          </PopoverContent>
        </Popover>
        <span className="md-body-small text-md-on-surface-variant">至</span>
        <Popover open={endOpen} onOpenChange={setEndOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label="结束日期" className={triggerClass}>
              {value.end}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="w-auto max-w-[calc(100vw_-_1.5rem)] overflow-x-auto p-0"
          >
            <Calendar
              mode="single"
              numberOfMonths={1}
              className="[--cell-size:2rem]"
              selected={toDate(value.end)}
              onSelect={handleEndSelect}
              disabled={disabledRange}
              autoFocus
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};

export default RangePicker;

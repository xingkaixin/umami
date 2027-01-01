import { DATA_TYPE, DATETIME_REGEX, FIELD_LENGTH } from './constants';
import { truncateString } from './format';
import type { DynamicDataType } from './types';

export interface KeyValueData {
  key: string;
  value: any;
  dataType: DynamicDataType;
}

const MAX_DATA_KEYS = 50;

export function flattenJSON(eventData: Record<string, any>): KeyValueData[] {
  const rows: KeyValueData[] = [];

  function flatten(obj: Record<string, any>, parentKey: string) {
    for (const [key, value] of Object.entries(obj)) {
      if (rows.length === MAX_DATA_KEYS) break;
      const fullKey = parentKey ? `${parentKey}.${key}` : key;

      if (value && typeof value === 'object' && !Array.isArray(value)) {
        flatten(value, fullKey);
      } else {
        rows.push(createKeyValue(fullKey, value));
      }
    }
  }

  flatten(eventData, '');
  return rows;
}

export function isValidDateValue(value: string) {
  if (typeof value !== 'string' || !DATETIME_REGEX.test(value) || Number.isNaN(Date.parse(value))) {
    return false;
  }

  // Date.parse rolls nonexistent days into the next month. Check the local date before any offset.
  const day = value.slice(0, 10);
  return new Date(day).toISOString().slice(0, 10) === day;
}

export function getDataType(value: any): string {
  let type: string = typeof value;

  if (isValidDateValue(value)) {
    type = 'date';
  }

  return type;
}

export function getStringValue(value: string, dataType: number) {
  if (dataType === DATA_TYPE.number) {
    return parseFloat(value).toFixed(4);
  }

  if (dataType === DATA_TYPE.date) {
    return new Date(value).toISOString();
  }

  return value;
}

export function getStoredStringValue(value: string, dataType: number) {
  const stringValue = getStringValue(value, dataType);

  if (dataType === DATA_TYPE.array && stringValue.length > FIELD_LENGTH.stringValue) {
    return null;
  }

  return truncateString(stringValue, FIELD_LENGTH.stringValue);
}

export function createKeyValue(key: string, value: any): KeyValueData {
  const type = getDataType(value);
  let dataType: DynamicDataType;
  let processedValue = value;

  switch (type) {
    case 'number':
      dataType = DATA_TYPE.number;
      break;
    case 'string':
      dataType = DATA_TYPE.string;
      break;
    case 'boolean':
      dataType = DATA_TYPE.boolean;
      processedValue = value ? 'true' : 'false';
      break;
    case 'date':
      dataType = DATA_TYPE.date;
      break;
    case 'object':
      dataType = DATA_TYPE.array;
      processedValue = JSON.stringify(value);
      break;
    default:
      dataType = DATA_TYPE.string;
      break;
  }

  return { key, value: processedValue, dataType };
}

export function objectToArray(obj: object) {
  return Object.keys(obj).map(key => obj[key]);
}

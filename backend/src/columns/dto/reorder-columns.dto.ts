import {
  IsArray,
  IsInt,
  ArrayNotEmpty,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/** 單一欄位的排序資訊 */
class ColumnOrderItem {
  @IsInt()
  id!: number;

  @IsInt()
  @Min(0, { message: 'position 不能為負數' })
  @Type(() => Number)
  position!: number;
}

export class ReorderColumnsDto {
  @IsArray()
  @ArrayNotEmpty({ message: '排序清單不能為空' })
  @ValidateNested({ each: true })
  @Type(() => ColumnOrderItem)
  columns!: ColumnOrderItem[];
}

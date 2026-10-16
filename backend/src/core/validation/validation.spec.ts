import { Type } from 'class-transformer';
import { IsInt, IsString, Max, ValidateNested } from 'class-validator';
import { ValidationFailedError } from '../../common/errors/domain-errors';
import { createValidationPipe } from './validation';

class NameDto {
  @IsString()
  value!: string;
}

class CreateDto {
  @Type(() => Number)
  @IsInt()
  @Max(2035)
  year!: number;

  @ValidateNested({ each: true })
  @Type(() => NameDto)
  names!: NameDto[];
}

const pipe = createValidationPipe();
const validate = (value: unknown) => pipe.transform(value, { type: 'body', metatype: CreateDto });

describe('global validation pipe', () => {
  it('transforms valid payloads into DTO instances', async () => {
    const result = await validate({ year: '1945', names: [{ value: 'Battir' }] });

    expect(result).toBeInstanceOf(CreateDto);
    expect(result.year).toBe(1945);
  });

  it('returns one detail per field, including nested ones', async () => {
    const error = await validate({ year: 2050, names: [{ value: 5 }] }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ValidationFailedError);
    const fields = (error as ValidationFailedError).details?.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['year', 'names.0.value']));
  });

  it('rejects unknown properties', async () => {
    const error = await validate({ year: 1945, names: [], isAdmin: true }).catch((e: unknown) => e);

    expect((error as ValidationFailedError).details).toContainEqual(expect.objectContaining({ field: 'isAdmin' }));
  });
});

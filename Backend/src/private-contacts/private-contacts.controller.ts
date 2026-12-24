import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { PrivateContactsService } from './private-contacts.service.js';
import { DTOContact, updateContact } from '../dto/privateContact.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Throttle } from '../common/throttler.js';

@Controller('private-contacts')
export class PrivateContactsController {
  constructor(private readonly servisKontak: PrivateContactsService) {}

  @Post('/create')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Body() kontakDto: DTOContact) {
    return this.servisKontak.create(kontakDto);
  }

  @Put('/update/:id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() perbaruiDto: updateContact,
  ) {
    return this.servisKontak.update(id, perbaruiDto);
  }
}

// Khusus Admin
@Controller('/admin/private-contacts')
@UseGuards(JwtAuthGuard)
export class AdminPrivateContactsController {
  constructor(
    private readonly servisKontakuntukAdmin: PrivateContactsService,
  ) {}

  @Get('/find/:id')
  async findOnebyAdmin(@Param('id') id: string) {
    return this.servisKontakuntukAdmin.findByOne(id);
  }

  @Delete('/delete/:id')
  async deletebyAdmin(@Param('id', ParseIntPipe) id: number) {
    return this.servisKontakuntukAdmin.delete(id);
  }
}

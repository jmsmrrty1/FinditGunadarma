import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { TambahKategori, UpdateKategori } from '../dto/categories.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly serviceCategories: CategoriesService) {}

  @Post('create')
  @UseGuards(JwtAuthGuard)
  async create(@Body() buatkategori: TambahKategori) {
    return this.serviceCategories.create(buatkategori);
  }

  @Get('findAll')
  async findAll() {
    return this.serviceCategories.findAll();
  }

  @Get('find/:id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.serviceCategories.findOne(id);
  }

  @Patch('update/:id')
  @UseGuards(JwtAuthGuard)
  async updateKategori(@Param('id', ParseIntPipe) id: number, @Body() updateKategori: UpdateKategori) {
    return this.serviceCategories.update(id, updateKategori)
  }

  @Delete('delete/:id')
  @UseGuards(JwtAuthGuard)
  async deleteKategori(@Param('id', ParseIntPipe) id: number) {
    return this.serviceCategories.delete(id)
  }
}

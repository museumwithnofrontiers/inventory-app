<?php

namespace App\Filament\Resources\ItemResource\RelationManagers;

use App\Enums\ItemType;
use App\Filament\Concerns\AuthorizesRelationMutations;
use App\Filament\Resources\ContextResource;
use App\Filament\Resources\ItemItemLinkResource;
use App\Filament\Resources\ItemResource;
use App\Filament\Support\MarkdownState;
use App\Filament\Support\TranslationFormSchema;
use App\Models\ItemItemLink;
use Filament\Actions\Action;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\TextInput;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

class OutgoingLinksRelationManager extends RelationManager
{
    use AuthorizesRelationMutations;

    protected static string $relationship = 'outgoingLinks';

    protected static ?string $recordTitleAttribute = 'id';

    protected static ?string $title = 'Outgoing links';

    public function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                TranslationFormSchema::itemSelectField(name: 'target_id', label: 'Target item'),
                TranslationFormSchema::contextSelectField(required: false),
                TextInput::make('display_order')
                    ->label('Display order')
                    ->helperText('The link\'s place among the item\'s related items in its context, from 1; 0 for none.')
                    ->numeric()
                    ->integer()
                    ->minValue(0)
                    ->default(0)
                    ->required(),
            ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([
                'target:id,internal_name,type',
                'context:id,internal_name',
            ])
                // The item's related items as the sites list them: per context, in
                // their display order (M1, pass 10), then as they were created.
                ->orderBy('context_id')
                ->orderBy('display_order')
                ->orderBy('created_at'))
            // Dragging renumbers the item's links from 1 in the order shown; each
            // context keeps its own links' relative order.
            ->reorderable('display_order')
            ->paginated([25, 50, 100])
            ->defaultPaginationPageOption(25)
            ->columns([
                TextColumn::make('display_order')
                    ->label('Order')
                    ->sortable(),
                TextColumn::make('target.internal_name')
                    ->formatStateUsing(MarkdownState::inline())
                    ->label('Target item')
                    ->sortable()
                    ->url(fn (ItemItemLink $record): ?string => $record->target
                        ? (auth()->user()?->can('view', $record->target) ? ItemResource::getUrl('view', ['record' => $record->target]) : null)
                        : null),
                TextColumn::make('target.type')
                    ->label('Target type')
                    ->badge()
                    ->formatStateUsing(fn (mixed $state): string => $state instanceof ItemType ? $state->label() : (is_scalar($state) ? (string) $state : '')),
                TextColumn::make('context.internal_name')
                    ->label('Context')
                    ->sortable()
                    ->url(fn (ItemItemLink $record): ?string => $record->context
                        ? (auth()->user()?->can('view', $record->context) ? ContextResource::getUrl('view', ['record' => $record->context]) : null)
                        : null),
                TextColumn::make('created_at')
                    ->label('Created')
                    ->dateTime()
                    ->sortable()
                    ->toggleable(isToggledHiddenByDefault: true),
            ])
            ->headerActions([
                CreateAction::make(),
            ])
            ->recordActions([
                Action::make('viewLink')
                    ->label('View link')
                    ->icon('heroicon-o-arrow-top-right-on-square')
                    ->url(fn (ItemItemLink $record): ?string => auth()->user()?->can('view', $record)
                        ? ItemItemLinkResource::getUrl('view', ['record' => $record])
                        : null)
                    ->openUrlInNewTab(),
                EditAction::make(),
                DeleteAction::make(),
            ]);
    }
}

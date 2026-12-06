<?php

namespace App\Filament\Resources;

use App\Filament\Concerns\HasBackwardCompatibilityColumn;
use App\Filament\Concerns\HasInternalNameColumn;
use App\Filament\Concerns\HasPlainTextRecordTitle;
use App\Filament\Concerns\HasTimestampsColumns;
use App\Filament\Concerns\HasUuidColumn;
use App\Filament\Resources\TimelineResource\Pages\CreateTimeline;
use App\Filament\Resources\TimelineResource\Pages\EditTimeline;
use App\Filament\Resources\TimelineResource\Pages\ListTimeline;
use App\Filament\Resources\TimelineResource\Pages\ViewTimeline;
use App\Filament\Resources\TimelineResource\RelationManagers\EventsRelationManager;
use App\Filament\Resources\TimelineResource\RelationManagers\TranslationsRelationManager;
use App\Filament\Support\CollectionDisplayLabel;
use App\Filament\Support\ExtraJsonField;
use App\Filament\Support\MarkdownState;
use App\Filament\Support\RecordSelect;
use App\Models\Collection;
use App\Models\Country;
use App\Models\Timeline;
use App\Support\Markdown\MarkdownText;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Actions\ViewAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\Gate;

class TimelineResource extends Resource
{
    use HasBackwardCompatibilityColumn;
    use HasInternalNameColumn;
    use HasPlainTextRecordTitle;
    use HasTimestampsColumns;
    use HasUuidColumn;

    protected static ?string $model = Timeline::class;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-clock';

    protected static string|\UnitEnum|null $navigationGroup = 'Inventory';

    protected static ?int $navigationSort = 8;

    protected static ?string $recordTitleAttribute = 'internal_name';

    public static function getGloballySearchableAttributes(): array
    {
        return ['id', 'internal_name', 'backward_compatibility'];
    }

    public static function getViewAnyAuthorizationResponse(): Response
    {
        return Gate::inspect('viewAny', static::getModel());
    }

    public static function shouldRegisterNavigation(): bool
    {
        return static::canViewAny();
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Core information')
                    ->schema([
                        TextInput::make('internal_name')
                            ->required()
                            ->maxLength(255)
                            ->unique(ignoreRecord: true),
                        Select::make('country_id')
                            ->label('Country')
                            ->getSearchResultsUsing(fn (string $search): array => Country::query()
                                ->where('internal_name', 'like', "%{$search}%")
                                ->orWhere('id', 'like', "%{$search}%")
                                ->orderBy('internal_name')
                                ->limit(50)
                                ->pluck('internal_name', 'id')
                                ->all()
                            )
                            ->getOptionLabelUsing(fn (mixed $value): string => is_string($value) ? (Country::find($value)->internal_name ?? $value) : '')
                            ->searchable()
                            ->nullable(),
                        RecordSelect::forCollections(required: false),
                        TextInput::make('backward_compatibility')
                            ->label('Legacy code')
                            ->maxLength(255)
                            ->nullable(),
                    ])
                    ->columns(2),
                Section::make('Metadata')
                    ->schema([
                        ExtraJsonField::formComponent(),
                    ])
                    ->collapsible()
                    ->collapsed(),
            ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->recordUrl(fn (Timeline $record): ?string => auth()->user()?->can('view', $record) ? static::getUrl('view', ['record' => $record]) : null)
            ->defaultSort('internal_name', 'asc')
            ->columns([
                static::internalNameColumn(),
                TextColumn::make('country.internal_name')
                    ->label('Country')
                    ->sortable()
                    ->toggleable(),
                TextColumn::make('collection.internal_name')
                    ->formatStateUsing(MarkdownState::inline())
                    ->label('Collection')
                    ->sortable()
                    ->toggleable(),
                static::backwardCompatibilityColumn(),
                static::uuidColumn(),
                ...static::timestampsColumns(),
            ])
            ->recordActions([
                ViewAction::make(),
                EditAction::make(),
                DeleteAction::make(),
            ])
            ->filters([
                SelectFilter::make('country_id')
                    ->label('Country')
                    ->getSearchResultsUsing(fn (string $search): array => Country::query()
                        ->where('internal_name', 'like', "%{$search}%")
                        ->orWhere('id', 'like', "%{$search}%")
                        ->orderBy('internal_name')
                        ->limit(50)
                        ->pluck('internal_name', 'id')
                        ->all()
                    )
                    ->getOptionLabelUsing(fn (mixed $value): string => is_string($value) ? (Country::find($value)->internal_name ?? $value) : '')
                    ->searchable(),
                SelectFilter::make('collection_id')
                    ->label('Collection')
                    ->getSearchResultsUsing(fn (string $search): array => CollectionDisplayLabel::withDisplayLabel(
                        Collection::query()
                            ->where('internal_name', 'like', "%{$search}%")
                            ->orWhere('backward_compatibility', 'like', "%{$search}%")
                            ->orWhere('id', 'like', "%{$search}%")
                            ->orderBy('internal_name')
                            ->limit(50)
                    )->get()->mapWithKeys(fn (Collection $c): array => [
                        $c->id => $c->display_label !== $c->internal_name
                            ? MarkdownText::plain($c->display_label).' ['.MarkdownText::plain($c->internal_name).']'
                            : MarkdownText::plain($c->internal_name),
                    ])->all())
                    ->getOptionLabelUsing(fn (mixed $value): string => CollectionDisplayLabel::resolveLabel($value) ?: (is_scalar($value) ? (string) $value : ''))
                    ->searchable(),
            ]);
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema
            ->inlineLabel()
            ->components([
                Section::make('Core Information')
                    ->schema([
                        TextEntry::make('internal_name')->formatStateUsing(MarkdownState::inline()),
                        TextEntry::make('country.internal_name')
                            ->label('Country'),
                        TextEntry::make('collection.internal_name')
                            ->formatStateUsing(MarkdownState::inline())
                            ->label('Collection'),
                    ])
                    ->columns(2),
                Section::make('System Information')
                    ->schema([
                        static::uuidInfolistEntry(),
                        TextEntry::make('backward_compatibility')
                            ->label('Legacy code'),
                        ...static::timestampsInfolistEntries(),
                    ])
                    ->columns(2)
                    ->collapsible()
                    ->collapsed(),
                Section::make('Metadata')
                    ->schema([
                        ExtraJsonField::infolistEntry(),
                    ])
                    ->collapsible()
                    ->collapsed(),
            ]);
    }

    public static function getRelations(): array
    {
        return [
            TranslationsRelationManager::class,
            EventsRelationManager::class,
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListTimeline::route('/'),
            'create' => CreateTimeline::route('/create'),
            'edit' => EditTimeline::route('/{record}/edit'),
            'view' => ViewTimeline::route('/{record}'),
        ];
    }
}

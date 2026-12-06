<?php

namespace App\Filament\Resources\TimelineResource\RelationManagers;

use App\Filament\Concerns\AuthorizesRelationMutations;
use App\Filament\Support\MarkdownState;
use App\Filament\Support\TranslationFormSchema;
use App\Models\Language;
use App\Models\Timeline;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\MarkdownEditor;
use Filament\Forms\Components\TextInput;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\Rules\Unique;

/**
 * A timeline's texts, one per language (B5, pass 10): its display title and
 * subtitle, where it has them, and its bibliography, as written. Timeline
 * texts have no Resource of their own, so they are created and edited here,
 * in a modal.
 */
class TranslationsRelationManager extends RelationManager
{
    use AuthorizesRelationMutations;

    protected static string $relationship = 'translations';

    protected static ?string $recordTitleAttribute = 'title';

    protected static ?string $title = 'Translations';

    public function form(Schema $schema): Schema
    {
        $timeline = $this->ownerTimeline();

        return $schema
            ->components([
                TranslationFormSchema::languageField()
                    ->unique(
                        table: 'timeline_translations',
                        column: 'language_id',
                        modifyRuleUsing: fn (Unique $rule): Unique => $rule->where('timeline_id', $timeline->id),
                        ignoreRecord: true,
                    )
                    ->validationMessages(['unique' => 'This timeline already has texts in this language.']),
                TextInput::make('title')
                    ->helperText('The timeline\'s display title, where it has one.')
                    ->maxLength(255)
                    ->nullable(),
                TextInput::make('subtitle')
                    ->maxLength(255)
                    ->nullable(),
                MarkdownEditor::make('bibliography')
                    ->helperText('The bibliography, as written: one entry after the other, a blank line between two.')
                    ->minHeight('7.5rem')
                    ->columnSpanFull(),
            ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([
                'language:id,internal_name',
            ]))
            ->defaultSort('language_id', 'asc')
            ->paginated([25, 50, 100])
            ->defaultPaginationPageOption(25)
            ->columns([
                TextColumn::make('language.internal_name')
                    ->label('Language')
                    ->sortable()
                    ->badge(),
                TextColumn::make('title')
                    ->formatStateUsing(MarkdownState::inline())
                    ->placeholder('—')
                    ->searchable()
                    ->sortable(),
                TextColumn::make('bibliography')
                    ->formatStateUsing(MarkdownState::inline())
                    ->limit(60)
                    ->placeholder('—'),
                TextColumn::make('updated_at')
                    ->label('Updated')
                    ->dateTime()
                    ->sortable()
                    ->toggleable(isToggledHiddenByDefault: true),
            ])
            ->headerActions([
                CreateAction::make()
                    ->fillForm(fn (): array => [
                        'language_id' => Language::default()->first()?->id,
                    ]),
            ])
            ->recordActions([
                EditAction::make(),
                DeleteAction::make(),
            ]);
    }

    private function ownerTimeline(): Timeline
    {
        /** @var Timeline $record */
        $record = $this->ownerRecord;

        return $record;
    }
}

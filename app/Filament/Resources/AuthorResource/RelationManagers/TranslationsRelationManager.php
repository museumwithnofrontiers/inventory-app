<?php

namespace App\Filament\Resources\AuthorResource\RelationManagers;

use App\Filament\Concerns\AuthorizesRelationMutations;
use App\Filament\Support\MarkdownState;
use App\Filament\Support\TranslationFormSchema;
use App\Models\Author;
use App\Models\Context;
use App\Models\Language;
use Filament\Actions\CreateAction;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\MarkdownEditor;
use Filament\Forms\Components\TextInput;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\Rules\Unique;

/**
 * An author's biography (curriculum), one per language and context. Author
 * translations have no Resource of their own, so they are created and edited
 * here, in a modal, as Contributor's and Dynasty's are. The text is kept as
 * written (ADR 006).
 */
class TranslationsRelationManager extends RelationManager
{
    use AuthorizesRelationMutations;

    protected static string $relationship = 'translations';

    protected static ?string $recordTitleAttribute = 'language_id';

    protected static ?string $title = 'Translations';

    public function form(Schema $schema): Schema
    {
        $ownerRecord = $this->ownerAuthor();

        return $schema
            ->components([
                TranslationFormSchema::languageField()
                    ->unique(
                        table: 'author_translations',
                        column: 'language_id',
                        modifyRuleUsing: fn (Unique $rule, Get $get): Unique => $rule
                            ->where('author_id', $ownerRecord->id)
                            ->where('context_id', $get('context_id')),
                        ignoreRecord: true,
                    )
                    ->validationMessages(['unique' => 'A translation for this language and context already exists.']),
                TranslationFormSchema::contextField(),
                MarkdownEditor::make('curriculum')
                    ->label('Biography')
                    ->minHeight('13.5rem')
                    ->nullable()
                    ->columnSpanFull(),
                TextInput::make('backward_compatibility')
                    ->label('Legacy ID')
                    ->maxLength(255)
                    ->nullable(),
                TranslationFormSchema::extraField(),
            ]);
    }

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([
                'language:id,internal_name',
                'context:id,internal_name',
            ]))
            ->defaultSort('language_id', 'asc')
            ->paginated([25, 50, 100])
            ->defaultPaginationPageOption(25)
            ->columns([
                TextColumn::make('language.internal_name')
                    ->label('Language')
                    ->sortable()
                    ->badge(),
                TextColumn::make('context.internal_name')
                    ->label('Context')
                    ->toggleable(),
                TextColumn::make('curriculum')
                    ->label('Biography')
                    ->searchable()
                    ->formatStateUsing(MarkdownState::excerpt(80)),
                TextColumn::make('backward_compatibility')
                    ->label('Legacy ID')
                    ->toggleable(isToggledHiddenByDefault: true),
                TextColumn::make('created_at')
                    ->label('Created')
                    ->dateTime()
                    ->sortable()
                    ->toggleable(isToggledHiddenByDefault: true),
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
                        'context_id' => Context::default()->first()?->id,
                    ]),
            ])
            ->recordActions([
                EditAction::make(),
                DeleteAction::make(),
            ]);
    }

    private function ownerAuthor(): Author
    {
        /** @var Author $record */
        $record = $this->ownerRecord;

        return $record;
    }
}

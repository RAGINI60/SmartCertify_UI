import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-tech-filter',
  imports: [CommonModule],
  templateUrl: './tech-filter.html',
  styleUrl: './tech-filter.css',
})
export class TechFilter {

  @Input() techList: {name: string, image: string}[]=[]
  @Output() technologySelected = new EventEmitter<string>();

  selectTechnology(techName: string) {
    this.technologySelected.emit(techName);
  }
  // techList = [
  //   { name: 'Angular', image: 'assets/angular.svg' },
  //   { name: 'React', image: 'assets/react.svg' },
  //   { name: 'Java', image: 'assets/java.svg' },
  //   { name: 'Sql', image: 'assets/sql.svg' },
  // ];
}
